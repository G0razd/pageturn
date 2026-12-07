import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import type { PdfBook, TocItem } from "./types.ts";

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

export async function openPdf(file: Blob, fileName: string): Promise<PdfBook> {
  const pdf = await getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const { info } = (await pdf.getMetadata().catch(() => ({ info: {} }))) as {
    info: { Title?: string; Author?: string; Language?: string };
  };
  const toc = await outlineToToc(pdf, await pdf.getOutline().catch(() => null));
  const texts = new Map<number, Promise<string>>();
  return {
    kind: "pdf",
    format: "pdf",
    pdf,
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
    destroy() {
      void pdf.destroy();
    },
  };
}
