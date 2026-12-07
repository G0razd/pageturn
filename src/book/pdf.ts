import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PagedBook, TocItem } from "./types.ts";

GlobalWorkerOptions.workerSrc = workerUrl;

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

export async function openPdf(file: Blob, fileName: string): Promise<PagedBook> {
  const pdf = await getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const { info } = (await pdf.getMetadata().catch(() => ({ info: {} }))) as {
    info: { Title?: string; Author?: string; Language?: string };
  };
  const toc = await outlineToToc(pdf, await pdf.getOutline().catch(() => null));
  const texts = new Map<number, Promise<string>>();
  return {
    kind: "paged",
    format: "pdf",
    pageCount: pdf.numPages,
    title: info.Title?.trim() || fileName.replace(/\.pdf$/i, ""),
    author: info.Author?.trim() ?? "",
    language: info.Language,
    toc,
    pageText(index) {
      let text = texts.get(index);
      if (!text) {
        text = pdf
          .getPage(index + 1)
          .then((page) => page.getTextContent())
          .then((content) =>
            content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join(""),
          );
        texts.set(index, text);
      }
      return text;
    },
    async pageAspect() {
      const viewport = (await pdf.getPage(1)).getViewport({ scale: 1 });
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
    destroy() {
      void pdf.destroy();
    },
  };
}
