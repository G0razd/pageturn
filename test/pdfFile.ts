export async function prepareNodePdf() {
  const { GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  await import("../src/book/pdf.ts");
  GlobalWorkerOptions.workerSrc = new URL(
    GlobalWorkerOptions.workerSrc.replace(/^\//, "../").replace(/[?].*$/, ""),
    import.meta.url,
  ).href;
  Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
      const source = new FileReader();
      source.onload = () => resolve(source.result as ArrayBuffer);
      source.readAsArrayBuffer(this);
    });
  };
}

const pageStream = (lines: string[]) =>
  `BT /F1 12 Tf 16 TL 40 740 Td ${lines.map((line) => `(${line.replace(/[()\\]/g, "\\$&")}) Tj T*`).join(" ")} ET`;

export function pdfFile(
  pages: string[][],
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
