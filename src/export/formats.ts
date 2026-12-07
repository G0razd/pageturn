import type { Book } from "../book/types.ts";

export type ExportFormat = "copy" | "txt" | "md" | "html" | "epub" | "pdf-print" | "pdf-original";

interface ExportFileType {
  extension: string;
  mime: string;
}

const FILE_TYPES: Partial<Record<ExportFormat, ExportFileType>> = {
  txt: { extension: "txt", mime: "text/plain;charset=utf-8" },
  md: { extension: "md", mime: "text/markdown;charset=utf-8" },
  html: { extension: "html", mime: "text/html;charset=utf-8" },
  epub: { extension: "epub", mime: "application/epub+zip" },
  "pdf-original": { extension: "pdf", mime: "application/pdf" },
};

const REFLOW_FORMATS: ExportFormat[] = ["copy", "txt", "md", "html", "epub", "pdf-print"];
const PDF_FORMATS: ExportFormat[] = ["copy", "txt", "md", "html", "epub", "pdf-original"];
const DJVU_FORMATS: ExportFormat[] = ["copy", "txt", "md", "html", "epub", "pdf-print"];

export function exportFormats(book: Book): ExportFormat[] {
  if (book.kind === "reflow") return REFLOW_FORMATS;
  return book.format === "pdf" ? PDF_FORMATS : DJVU_FORMATS;
}

export function exportFileType(format: ExportFormat): ExportFileType | null {
  return FILE_TYPES[format] ?? null;
}

export function exportFileName(title: string, extension: string): string {
  let cleaned = "";
  for (const char of title) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x20 && code !== 0x7f && !'\\/:*?"<>|'.includes(char)) cleaned += char;
  }
  const base = cleaned
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120)
    .replace(/^[.\s]+|[.\s]+$/g, "");
  return `${base || "book"}.${extension}`;
}
