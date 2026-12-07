import { t } from "../i18n/translate.ts";
import type { Book } from "./types.ts";
import { repairC1Book } from "./c1Repair.ts";
import { splitLargeChapters } from "./splitChapters.ts";

type BookFormat =
  "mobi" | "azw3" | "epub" | "pdf" | "djvu" | "fb2" | "fbz" | "cbz" | "zip" | "rar" | "txt" | "html";

export const ACCEPTED_EXTENSIONS = [
  ".epub",
  ".mobi",
  ".azw3",
  ".azw",
  ".prc",
  ".pdf",
  ".djvu",
  ".djv",
  ".fb2",
  ".fbz",
  ".fb2.zip",
  ".cbz",
  ".cbr",
  ".zip",
  ".rar",
  ".txt",
  ".text",
  ".html",
  ".htm",
  ".xhtml",
];

const SNIFF_BYTES = 2048;
const ZIP_NAME_OFFSET = 30;
const IMAGE_ENTRY = /\.(?:jpe?g|png|gif|webp|bmp|avif|svg)$/i;
const XML_PROLOG = String.raw`(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*`;
const FICTION_BOOK = new RegExp(String.raw`^${XML_PROLOG}<FictionBook[\s>]`);
const HTML_DOCUMENT = new RegExp(String.raw`^${XML_PROLOG}<(?:!doctype\s+html|html[\s>])`, "i");
const RAR_MAGIC = "Rar!\x1a\x07";
const BYTE_ORDER_MARK = /^(?:\uFEFF|\u00ef\u00bb\u00bf)/;

export async function detectFormat(file: Blob, name: string): Promise<BookFormat | null> {
  const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  if (ascii(0, 5) === "%PDF-") return "pdf";
  if (ascii(0, 8) === "AT&TFORM" && /^DJV[MU]$/.test(ascii(12, 16))) return "djvu";
  if (ascii(60, 68) === "BOOKMOBI") return /\.azw3$/i.test(name) ? "azw3" : "mobi";
  if (ascii(0, 4) === "PK\x03\x04") {
    if (ascii(30, 58) === "mimetypeapplication/epub+zip" || /\.epub$/i.test(name)) return "epub";
    const entryName = ascii(ZIP_NAME_OFFSET, ZIP_NAME_OFFSET + (head[26]! | (head[27]! << 8)));
    if (/\.fb2$/i.test(entryName) || /\.(?:fbz|fb2\.zip)$/i.test(name)) return "fbz";
    if (IMAGE_ENTRY.test(entryName) || /\.cbz$/i.test(name)) return "cbz";
    return "zip";
  }
  if (ascii(0, 6) === RAR_MAGIC) return "rar";
  if (head.includes(0)) return null;
  const text = new TextDecoder("latin1").decode(head).replace(BYTE_ORDER_MARK, "").trimStart();
  if (FICTION_BOOK.test(text)) return "fb2";
  if (HTML_DOCUMENT.test(text)) return "html";
  if (/\.fb2$/i.test(name) && text.startsWith("<")) return "fb2";
  if (/\.(?:html?|xhtml)$/i.test(name) && text.startsWith("<")) return "html";
  if (/\.(?:txt|text)$/i.test(name)) return "txt";
  return null;
}

export async function openBook(file: Blob, name: string): Promise<Book> {
  const book = await openFormat(file, name);
  return book.kind === "reflow" ? splitLargeChapters(repairC1Book(book)) : book;
}

async function openFormat(file: Blob, name: string): Promise<Book> {
  const format = await detectFormat(file, name);
  if (format === "pdf") return (await import("./pdf.ts")).openPdf(file, name);
  if (format === "djvu") return (await import("./djvu.ts")).openDjvu(file, name);
  if (format === "epub") return (await import("./epub.ts")).openEpub(file);
  if (format === "mobi" || format === "azw3") return (await import("./mobi.ts")).openMobi(file, format);
  if (format === "fb2") return (await import("./fb2.ts")).openFb2(file);
  if (format === "fbz") return (await import("./fb2.ts")).openFbz(file);
  if (format === "cbz") return (await import("./comic.ts")).openCbz(file, name);
  if (format === "zip") return (await import("./zip.ts")).openZip(file, name);
  if (format === "rar") return (await import("./rar.ts")).openRar(file, name);
  if (format === "txt") return (await import("./txt.ts")).openText(file, name);
  if (format === "html") return (await import("./html.ts")).openHtml(file, name);
  throw new Error(t("error.unsupported", { name }));
}
