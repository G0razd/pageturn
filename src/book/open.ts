import type { Book } from "./types.ts";

type BookFormat = "mobi" | "azw3" | "epub" | "pdf";

export const ACCEPTED_EXTENSIONS = [".epub", ".mobi", ".azw3", ".azw", ".prc", ".pdf"];

export async function detectFormat(file: Blob, name: string): Promise<BookFormat | null> {
  const head = new Uint8Array(await file.slice(0, 68).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  if (ascii(0, 5) === "%PDF-") return "pdf";
  if (ascii(60, 68) === "BOOKMOBI") return /\.azw3$/i.test(name) ? "azw3" : "mobi";
  if (
    ascii(0, 4) === "PK\x03\x04" &&
    (ascii(30, 58) === "mimetypeapplication/epub+zip" || /\.epub$/i.test(name))
  )
    return "epub";
  return null;
}

export async function openBook(file: Blob, name: string): Promise<Book> {
  const format = await detectFormat(file, name);
  if (format === "pdf") return (await import("./pdf.ts")).openPdf(file, name);
  if (format === "epub") return (await import("./epub.ts")).openEpub(file);
  if (format === "mobi" || format === "azw3") return (await import("./mobi.ts")).openMobi(file, format);
  throw new Error(`“${name}” is not an EPUB, MOBI, AZW3 or PDF file.`);
}
