import type { EncodingRepair } from "./encodingRepair.ts";
import type { TextFix } from "./textEncoding.ts";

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
  continued?: boolean;
  joinDepth?: number;
  repeatsCover?: boolean;
}

export interface ReflowBook extends BookMeta {
  kind: "reflow";
  format: "mobi" | "azw3" | "epub" | "fb2" | "cbz" | "txt" | "html" | "docx" | "odt" | "rtf" | "doc";
  css: string;
  colorCss?: string;
  fontCss?: string;
  lineCss?: string;
  textScale?: number;
  notice?: string;
  chapters: Chapter[];
  toc: TocItem[];
  textFix?: TextFixControl<EncodingRepair>;
  destroy(): void;
}

export interface TextFixControl<Fix = TextFix> {
  fix: Fix;
  isEnabled(): boolean;
  setEnabled(enabled: boolean): void;
}

export interface PagedBook extends BookMeta {
  kind: "paged";
  format: "pdf" | "djvu";
  pageCount: number;
  toc: TocItem[];
  complete?: Promise<void>;
  pageText(index: number): Promise<string>;
  paragraphText?(index: number): Promise<string>;
  pageAspect(index: number): Promise<number> | number;
  renderPage(
    index: number,
    canvas: HTMLCanvasElement,
    cssWidth: number,
    pixelRatio: number,
    signal?: AbortSignal,
  ): Promise<void>;
  renderTextLayer?(
    index: number,
    container: HTMLElement,
    cssWidth: number,
    signal?: AbortSignal,
  ): Promise<void>;
  textFix?: TextFixControl;
  destroy(): void;
}

export type Book = ReflowBook | PagedBook;

export type ArchiveEntries = Map<string, Uint8Array>;

export interface Location {
  unit: number;
  progress: number;
}

export interface TextSpan {
  unit: number;
  start: number;
  end: number;
}

export type NavRequest =
  | { kind: "target"; target: Target }
  | { kind: "location"; location: Location }
  | ({ kind: "text" } & TextSpan);

export const unitCount = (book: Book) => (book.kind === "paged" ? book.pageCount : book.chapters.length);

export type AskPassword = (wrong: boolean) => Promise<string>;
