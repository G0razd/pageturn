import { prepareBlobs } from "./blobs.ts";

export async function prepareNodePdf() {
  const { GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  await import("../src/book/pdf.ts");
  GlobalWorkerOptions.workerSrc = new URL(
    GlobalWorkerOptions.workerSrc.replace(/^\//, "../").replace(/[?].*$/, ""),
    import.meta.url,
  ).href;
  prepareBlobs();
}

export interface PdfFileLine {
  text: string;
  indent?: number;
  gap?: number;
}

function pageStream(lines: (string | PdfFileLine)[]): string {
  let y = 740;
  const shown = lines.map((line) => {
    const { text, indent = 0, gap = 0 } = typeof line === "string" ? { text: line } : line;
    y -= gap;
    const placed = `1 0 0 1 ${40 + indent} ${y} Tm (${text.replace(/[()\\]/g, "\\$&")}) Tj`;
    y -= 16;
    return placed;
  });
  return `BT /F1 12 Tf ${shown.join(" ")} ET`;
}

export function pdfFile(
  pages: (string | PdfFileLine)[][],
  outline: [label: string, page: number][] = [],
  sizes: [width: number, height: number][] = [],
): Blob {
  const pageId = (index: number) => 10 + index * 2;
  const outlineId = (index: number) => 1000 + index;
  const objects = [
    "1 0 obj<</Type/Catalog/Pages 2 0 R/Outlines 4 0 R>>endobj",
    `2 0 obj<</Type/Pages/Kids[${pages.map((_, index) => `${pageId(index)} 0 R`).join(" ")}]/Count ${pages.length}>>endobj`,
    "3 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>endobj",
    outline.length
      ? `4 0 obj<</Type/Outlines/First ${outlineId(0)} 0 R/Last ${outlineId(outline.length - 1)} 0 R/Count ${outline.length}>>endobj`
      : "4 0 obj<</Type/Outlines/Count 0>>endobj",
    ...pages.flatMap((lines, index) => {
      const stream = pageStream(lines);
      return [
        `${pageId(index)} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${(sizes[index] ?? [595, 842]).join(" ")}]/Resources<</Font<</F1 3 0 R>>>>/Contents ${pageId(index) + 1} 0 R>>endobj`,
        `${pageId(index) + 1} 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj`,
      ];
    }),
    ...outline.map(([label, page], index) => {
      const next = index + 1 < outline.length ? `/Next ${outlineId(index + 1)} 0 R` : "";
      return `${outlineId(index)} 0 obj<</Title(${label})/Parent 4 0 R${next}/Dest[${pageId(page - 1)} 0 R/Fit]>>endobj`;
    }),
  ];
  const source = `%PDF-1.4\n${objects.join("\n")}\ntrailer<</Size 2000/Root 1 0 R>>\n%%EOF`;
  return new Blob([Uint8Array.from(source, (char) => char.charCodeAt(0))]);
}
