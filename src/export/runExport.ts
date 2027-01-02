import type { Book } from "../book/types.ts";
import { t } from "../i18n/translate.ts";
import { copyAllText, downloadBlob } from "./download.ts";
import { CopyRefused } from "./copyRefused.ts";
import { buildEpub } from "./epub.ts";
import { exportFileName, exportFileType, exportFormats } from "./formats.ts";
import type { ExportFormat } from "./formats.ts";
import { buildHtmlDocument } from "./html.ts";
import { bookToMarkdown } from "./markdown.ts";
import { pagedExportBook, reflowExportBook } from "./model.ts";
import type { ExportBook } from "./model.ts";
import { printBook, printRenderedPages } from "./print.ts";
import { loadPrintSetup, type PrintSetup } from "./printOptions.ts";
import { bookToText, extractPageTexts, hasText } from "./text.ts";
import type { ProgressOptions } from "./text.ts";

export interface ExportOptions extends ProgressOptions {
  originalFile?: Blob | Promise<Blob>;
  print?: PrintSetup;
}

export type ExportResult =
  | { kind: "copied"; characters: number }
  | { kind: "downloaded"; fileName: string; bytes: number }
  | { kind: "printed" };

const TEXT_ONLY = new Set<ExportFormat>(["copy", "txt", "md"]);

async function toExportBook(book: Book, options: ProgressOptions): Promise<ExportBook> {
  if (book.kind === "reflow") return reflowExportBook(book);
  return pagedExportBook(book, await extractPageTexts(book, options));
}

async function download(book: Book, format: ExportFormat, blob: Blob): Promise<ExportResult> {
  const fileName = exportFileName(book.title, exportFileType(format)?.extension ?? "txt");
  downloadBlob(blob, fileName);
  return { kind: "downloaded", fileName, bytes: blob.size };
}

export async function copyText(text: string): Promise<ExportResult> {
  try {
    await copyAllText(text);
  } catch {
    throw new CopyRefused(text);
  }
  return { kind: "copied", characters: text.length };
}

export async function runExport(
  book: Book,
  format: ExportFormat,
  { originalFile, print, ...progress }: ExportOptions = {},
): Promise<ExportResult> {
  if (!exportFormats(book).includes(format)) throw new Error(`Cannot export this book as ${format}`);
  if (book.kind === "paged" && book.complete) await book.complete;
  const mime = exportFileType(format)?.mime ?? "application/octet-stream";
  if (format === "pdf-original") {
    if (!originalFile) throw new Error("The original file is not available");
    const file = await originalFile;
    progress.signal?.throwIfAborted();
    return download(book, format, new Blob([file], { type: mime }));
  }
  if (format === "pdf-print") {
    const setup = print ?? loadPrintSetup();
    if (book.kind === "paged") await printRenderedPages(book, setup, progress);
    else await printBook(reflowExportBook(book), setup, progress.signal);
    return { kind: "printed" };
  }
  const exportBook = await toExportBook(book, progress);
  if ((book.kind === "paged" || TEXT_ONLY.has(format)) && !hasText(exportBook))
    throw new Error(t("export.noText"));
  if (format === "copy") {
    return copyText(bookToText(exportBook));
  }
  if (format === "txt") return download(book, format, new Blob([bookToText(exportBook)], { type: mime }));
  if (format === "md") return download(book, format, new Blob([bookToMarkdown(exportBook)], { type: mime }));
  if (format === "html") {
    return download(
      book,
      format,
      new Blob([await buildHtmlDocument(exportBook, progress.signal)], { type: mime }),
    );
  }
  return download(book, format, new Blob([await buildEpub(exportBook, progress.signal)], { type: mime }));
}
