import {
  getDocument,
  GlobalWorkerOptions,
  PDFDataRangeTransport,
  PasswordResponses,
  TextLayer,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url&no-inline";
import { t } from "../i18n/translate.ts";
import { textLayerScale } from "../reader/textLayerScale.ts";
import type { ArrivingFile } from "./arrivingFile.ts";
import { BookError } from "./bookError.ts";
import { assetUrl } from "./assets.ts";
import { rememberPageTexts } from "./pageTexts.ts";
import { pdfLines, textWithParagraphs } from "./pdfLines.ts";
import { detectTextFix, fixTextRuns, type TextFix } from "./textEncoding.ts";
import { loadTextFixChoice, saveTextFixChoice } from "./textFixChoice.ts";
import type { AskPassword, PagedBook, TextFixControl, TocItem } from "./types.ts";

GlobalWorkerOptions.workerSrc = workerUrl;

type TextContent = Awaited<ReturnType<PDFPageProxy["getTextContent"]>>;
type Outline = Awaited<ReturnType<PDFDocumentProxy["getOutline"]>>;

async function outlineToToc(pdf: PDFDocumentProxy, outline: Outline | null): Promise<TocItem[]> {
  const items: TocItem[] = [];
  for (const node of outline ?? []) {
    let unit: number | null = null;
    try {
      const dest = typeof node.dest === "string" ? await pdf.getDestination(node.dest) : node.dest;
      const ref = dest?.[0];
      if (ref && typeof ref === "object") unit = await pdf.getPageIndex(ref);
      else if (typeof ref === "number") unit = ref;
    } catch {
      unit = null;
    }
    items.push({
      label: node.title.trim() || "Untitled",
      target: unit === null ? null : { unit },
      children: await outlineToToc(pdf, node.items as Outline),
    });
  }
  return items;
}

const WORKER_FAILURE = "Setting up fake worker failed";
const SAMPLE_PAGES = 8;
const PART_BYTES = 16 * 1024;

function pageString(content: TextContent): string {
  return content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join("");
}

function pageTexts(content: TextContent): { text: string; paragraphs: string } {
  const runs = content.items.filter((item) => "str" in item);
  const isVertical = (fontName: string) => content.styles[fontName]?.vertical ?? false;
  return { text: pageString(content), paragraphs: textWithParagraphs(pdfLines(runs, isVertical)) };
}

function fixedContent(content: TextContent, fix: TextFix): TextContent {
  const runs = fixTextRuns(
    content.items.map((item) => ("str" in item ? item : { str: "", hasEOL: false })),
    fix,
  );
  return {
    ...content,
    items: content.items.map((item, index) => ("str" in item ? { ...item, str: runs[index]! } : item)),
  };
}

async function detectPdfTextFix(pdf: PDFDocumentProxy): Promise<TextFixControl | undefined> {
  const pages = Array.from({ length: Math.min(pdf.numPages, SAMPLE_PAGES) }, (_, i) =>
    Math.floor((i * pdf.numPages) / Math.min(pdf.numPages, SAMPLE_PAGES)),
  );
  const samples = await Promise.all(
    pages.map((index) =>
      pdf
        .getPage(index + 1)
        .then((page) => page.getTextContent())
        .then(pageString)
        .catch(() => ""),
    ),
  );
  const fix = detectTextFix(samples.join("\n"));
  if (!fix) return undefined;
  const bookKey = pdf.fingerprints[0] ?? "";
  let enabled = loadTextFixChoice(bookKey) ?? true;
  return {
    fix,
    isEnabled: () => enabled,
    setEnabled(value) {
      enabled = value;
      saveTextFixChoice(bookKey, value);
    },
  };
}

function partsOf(file: ArrivingFile): PDFDataRangeTransport {
  const parts = new PDFDataRangeTransport(file.size, null);
  const closed = new AbortController();
  parts.abort = () => closed.abort();
  parts.requestDataRange = (begin, end) =>
    void file.readPart(begin, end, closed.signal).then((bytes) => {
      if (bytes && !closed.signal.aborted) parts.onDataRange(begin, bytes);
    });
  file.onBytes((bytes) => {
    if (!closed.signal.aborted) parts.onDataProgressiveRead(bytes.slice());
  });
  return parts;
}

async function arrivalFailure({ whole, size }: ArrivingFile): Promise<never> {
  if ((await whole).size !== size) throw new Error("The file has another size than the server said");
  return new Promise(() => undefined);
}

async function openDocument(
  source: { data: Uint8Array } | { range: PDFDataRangeTransport; rangeChunkSize: number },
  askPassword?: AskPassword,
  givenUp?: AbortSignal,
): Promise<PDFDocumentProxy> {
  const task = getDocument({
    ...source,
    cMapUrl: assetUrl("pdfCharacterMaps")?.replace(/[/]?$/, "/"),
    cMapPacked: true,
  });
  givenUp?.addEventListener("abort", () => void task.destroy(), { once: true });
  if (askPassword)
    task.onPassword = (answer: (password: unknown) => void, reason: number) =>
      askPassword(reason === PasswordResponses.INCORRECT_PASSWORD).then(answer, () =>
        answer(new Error("No password")),
      );
  try {
    return await task.promise;
  } catch (failure) {
    void task.destroy();
    if (failure instanceof Error && failure.name === "PasswordException")
      throw new BookError(t("pdf.encrypted"), { cause: failure });
    if (failure instanceof Error && failure.message.startsWith(WORKER_FAILURE))
      throw new BookError(failure.message, { cause: failure });
    throw failure;
  }
}

export async function openPdf(
  file: Blob | ArrivingFile,
  fileName: string,
  askPassword?: AskPassword,
): Promise<PagedBook> {
  GlobalWorkerOptions.workerSrc = assetUrl("pdfWorker") ?? GlobalWorkerOptions.workerSrc;
  if (!("readPart" in file)) {
    const data = new Uint8Array(await file.arrayBuffer());
    return readDocument(await openDocument({ data }, askPassword), fileName);
  }
  const givenUp = new AbortController();
  const opening = openDocument(
    { range: partsOf(file), rangeChunkSize: PART_BYTES },
    askPassword,
    givenUp.signal,
  ).then((pdf) => readDocument(pdf, fileName, file.whole));
  try {
    return await Promise.race([opening, arrivalFailure(file)]);
  } catch (failure) {
    givenUp.abort();
    throw failure;
  }
}

async function readDocument(
  pdf: PDFDocumentProxy,
  fileName: string,
  arrival?: Promise<unknown>,
): Promise<PagedBook> {
  const { info } = (await pdf.getMetadata().catch(() => ({ info: {} }))) as {
    info: { Title?: string; Author?: string; Language?: string };
  };
  let textFix: TextFixControl | undefined;
  const pageContent = async (page: PDFPageProxy) => {
    const content = await page.getTextContent();
    return textFix?.isEnabled() ? fixedContent(content, textFix.fix) : content;
  };
  const texts = rememberPageTexts((index) =>
    pdf
      .getPage(index + 1)
      .then(pageContent)
      .then(pageTexts),
  );
  const book: PagedBook = {
    kind: "paged",
    format: "pdf",
    pageCount: pdf.numPages,
    title: info.Title?.trim() || fileName.replace(/\.pdf$/i, ""),
    author: info.Author?.trim() ?? "",
    language: info.Language,
    toc: [],
    pageText: (index) => texts.get(index).then(({ text }) => text),
    paragraphText: (index) => texts.get(index).then(({ paragraphs }) => paragraphs),
    async pageAspect(index) {
      const viewport = (await pdf.getPage(index + 1)).getViewport({ scale: 1 });
      return viewport.width / viewport.height;
    },
    async renderPage(index, canvas, cssWidth, pixelRatio, signal) {
      const page = await pdf.getPage(index + 1);
      if (signal?.aborted) return;
      const viewport = page.getViewport({
        scale: (cssWidth / page.getViewport({ scale: 1 }).width) * pixelRatio,
      });
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const task = page.render({ canvasContext: canvas.getContext("2d")!, viewport });
      signal?.addEventListener("abort", () => task.cancel(), { once: true });
      await task.promise.catch((error: unknown) => {
        if (!(error instanceof Error && error.name === "RenderingCancelledException")) throw error;
      });
    },
    async renderTextLayer(index, container, cssWidth, signal) {
      const page = await pdf.getPage(index + 1);
      if (signal?.aborted) return;
      const viewport = page.getViewport({
        scale: textLayerScale(page.getViewport({ scale: 1 }).width, cssWidth),
      });
      container.style.setProperty("--scale-factor", String(viewport.scale));
      const textContentSource = await pageContent(page);
      if (signal?.aborted) return;
      const layer = new TextLayer({ textContentSource, container, viewport });
      signal?.addEventListener("abort", () => layer.cancel(), { once: true });
      await layer.render().catch((error: unknown) => {
        if (!(error instanceof Error && error.name === "AbortException")) throw error;
      });
    },
    destroy() {
      void pdf.destroy();
    },
  };
  const readTocAndTextFix = async () => {
    book.toc = await outlineToToc(pdf, await pdf.getOutline().catch(() => null));
    const found = await detectPdfTextFix(pdf);
    if (!found) return;
    textFix = found;
    texts.clear();
    book.textFix = {
      ...found,
      setEnabled(value) {
        found.setEnabled(value);
        texts.clear();
      },
    };
  };
  if (arrival) book.complete = arrival.then(readTocAndTextFix).catch(() => undefined);
  else await readTocAndTextFix();
  return book;
}
