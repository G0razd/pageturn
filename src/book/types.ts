import type { PDFDocumentProxy } from "pdfjs-dist";

export interface Target {
  unit: number;
  anchor?: string;
}

export interface TocItem {
  label: string;
  target: Target | null;
  children: TocItem[];
}

interface BookMeta {
  title: string;
  author: string;
  language?: string;
  coverUrl?: string;
}

export interface Chapter {
  html: string;
  text: string;
  title: string;
}

export interface ReflowBook extends BookMeta {
  kind: "reflow";
  format: "mobi" | "azw3" | "epub" | "fb2" | "cbz" | "txt" | "html";
  css: string;
  chapters: Chapter[];
  toc: TocItem[];
  destroy(): void;
}

export interface PdfBook extends BookMeta {
  kind: "pdf";
  format: "pdf";
  pdf: PDFDocumentProxy;
  pageCount: number;
  toc: TocItem[];
  pageText(index: number): Promise<string>;
  destroy(): void;
}

export type Book = ReflowBook | PdfBook;

export type ArchiveEntries = Map<string, Uint8Array>;

export interface Location {
  unit: number;
  progress: number;
}

export type NavRequest =
  | { kind: "target"; target: Target }
  | { kind: "location"; location: Location }
  | { kind: "text"; unit: number; start: number; end: number };

export const unitCount = (book: Book) => (book.kind === "pdf" ? book.pageCount : book.chapters.length);
