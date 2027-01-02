import { t } from "../i18n/translate.ts";
import type { ArrivingFile } from "./arrivingFile.ts";
import type { AskPassword, Book } from "./types.ts";
import { BookError, loadPart, openingError } from "./bookError.ts";
import { markedCharset } from "./charset.ts";
import { repairBookEncoding } from "./encodingRepair.ts";
import { splitLargeChapters } from "./splitChapters.ts";

type BookFormat =
  | "mobi"
  | "azw3"
  | "epub"
  | "pdf"
  | "djvu"
  | "fb2"
  | "fbz"
  | "cbz"
  | "zip"
  | "rar"
  | "txt"
  | "html"
  | "docx"
  | "odt"
  | "rtf"
  | "doc";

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
  ".docx",
  ".docm",
  ".dotx",
  ".dotm",
  ".odt",
  ".rtf",
  ".doc",
];

const SNIFF_BYTES = 2048;
const ZIP_NAME_OFFSET = 30;
const XML_PROLOG = String.raw`(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*`;
const FICTION_BOOK = new RegExp(String.raw`^${XML_PROLOG}<FictionBook[\s>]`);
const HTML_DOCUMENT = new RegExp(String.raw`^${XML_PROLOG}<(?:!doctype\s+html|html[\s>])`, "i");
const RAR_MAGIC = "Rar!\x1a\x07";
const ODT_MIMETYPE = "mimetypeapplication/vnd.oasis.opendocument.text";
const WORD_NAME = /\.(?:docx|docm|dotx|dotm)$/i;
const WORD_ENTRY = "word/document.xml";
const CFB_MAGIC = "\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1";
const ZIP_END = 0x06054b50;
const ZIP_END_SIZE = 22;
const ZIP_COMMENT_MAX = 0xffff;
const ZIP_ENTRY = 0x02014b50;
const ZIP_ENTRY_SIZE = 46;
const BYTE_ORDER_MARK = /^(?:\uFEFF|\u00ef\u00bb\u00bf)/;

async function zipEntryNames(file: Blob): Promise<string[]> {
  const tailSize = Math.min(file.size, ZIP_END_SIZE + ZIP_COMMENT_MAX);
  const tail = new Uint8Array(await file.slice(file.size - tailSize).arrayBuffer());
  const view = new DataView(tail.buffer);
  for (let end = tail.length - ZIP_END_SIZE; end >= 0; end--) {
    if (view.getUint32(end, true) !== ZIP_END) continue;
    const size = view.getUint32(end + 12, true);
    const offset = view.getUint32(end + 16, true);
    const directory = new Uint8Array(await file.slice(offset, offset + size).arrayBuffer());
    const entries = new DataView(directory.buffer);
    const names: string[] = [];
    for (let at = 0; at + ZIP_ENTRY_SIZE <= directory.length && entries.getUint32(at, true) === ZIP_ENTRY;) {
      const nameLength = entries.getUint16(at + 28, true);
      names.push(
        String.fromCharCode(...directory.subarray(at + ZIP_ENTRY_SIZE, at + ZIP_ENTRY_SIZE + nameLength)),
      );
      at += ZIP_ENTRY_SIZE + nameLength + entries.getUint16(at + 30, true) + entries.getUint16(at + 32, true);
    }
    return names;
  }
  return [];
}

export async function detectFormat(file: Blob, name: string): Promise<BookFormat | null> {
  const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...head.slice(from, to));
  if (ascii(0, 5) === "%PDF-") return "pdf";
  if (ascii(0, 8) === "AT&TFORM" && /^DJV[MU]$/.test(ascii(12, 16))) return "djvu";
  if (ascii(60, 68) === "BOOKMOBI") return /\.azw3$/i.test(name) ? "azw3" : "mobi";
  if (ascii(0, 4) === "PK\x03\x04") {
    if (ascii(30, 58) === "mimetypeapplication/epub+zip" || /\.epub$/i.test(name)) return "epub";
    if (ascii(30, 30 + ODT_MIMETYPE.length) === ODT_MIMETYPE || /\.odt$/i.test(name)) return "odt";
    if (WORD_NAME.test(name)) return "docx";
    const entryName = ascii(ZIP_NAME_OFFSET, ZIP_NAME_OFFSET + (head[26]! | (head[27]! << 8)));
    if (/\.fb2$/i.test(entryName) || /\.(?:fbz|fb2\.zip)$/i.test(name)) return "fbz";
    if (/\.cbz$/i.test(name)) return "cbz";
    return (await zipEntryNames(file)).includes(WORD_ENTRY) ? "docx" : "zip";
  }
  if (ascii(0, 8) === CFB_MAGIC) return "doc";
  if (ascii(0, 6) === RAR_MAGIC) return "rar";
  const marked = markedCharset(head);
  const wide = marked !== null && marked !== "utf-8";
  const text = new TextDecoder(wide ? marked : "latin1")
    .decode(head)
    .replace(BYTE_ORDER_MARK, "")
    .trimStart();
  if (text.includes(String.fromCharCode(0))) return null;
  if (!wide && text.startsWith("{\\rtf")) return "rtf";
  if (FICTION_BOOK.test(text)) return wide ? null : "fb2";
  if (HTML_DOCUMENT.test(text)) return "html";
  if (!wide && /\.fb2$/i.test(name) && text.startsWith("<")) return "fb2";
  if (/\.(?:html?|xhtml)$/i.test(name) && text.startsWith("<")) return "html";
  if (/\.(?:txt|text)$/i.test(name)) return "txt";
  return null;
}

export async function openBook(file: Blob, name: string, askPassword?: AskPassword): Promise<Book> {
  const format = await detectFormat(file, name);
  try {
    return await readBook(format, file, name, askPassword);
  } catch (failure) {
    throw openingError(failure);
  }
}

export async function openArrivingPdf(
  file: ArrivingFile,
  name: string,
  askPassword?: AskPassword,
): Promise<Book | null> {
  try {
    return await (await loadPart(import("./pdf.ts"))).openPdf(file, name, askPassword);
  } catch (failure) {
    if (failure instanceof BookError) throw failure;
    return null;
  }
}

async function readBook(
  format: BookFormat | null,
  file: Blob,
  name: string,
  askPassword?: AskPassword,
): Promise<Book> {
  const book = await openFormat(format, file, name, askPassword);
  if (book.kind !== "reflow") return book;
  const { withInertFiles } = await loadPart(import("./bookFiles.ts"));
  return repairBookEncoding(splitLargeChapters(await withInertFiles(book)));
}

async function openFormat(
  format: BookFormat | null,
  file: Blob,
  name: string,
  askPassword?: AskPassword,
): Promise<Book> {
  if (format === "pdf") return (await loadPart(import("./pdf.ts"))).openPdf(file, name, askPassword);
  if (format === "djvu") return (await loadPart(import("./djvu.ts"))).openDjvu(file, name);
  if (format === "epub") return (await loadPart(import("./epub.ts"))).openEpub(file);
  if (format === "mobi" || format === "azw3")
    return (await loadPart(import("./mobi.ts"))).openMobi(file, format);
  if (format === "fb2") return (await loadPart(import("./fb2.ts"))).openFb2(file);
  if (format === "fbz") return (await loadPart(import("./fb2.ts"))).openFbz(file);
  if (format === "cbz") return (await loadPart(import("./comic.ts"))).openCbz(file, name);
  if (format === "zip") return (await loadPart(import("./zip.ts"))).openZip(file, name, askPassword);
  if (format === "rar") return (await loadPart(import("./rar.ts"))).openRar(file, name, askPassword);
  if (format === "txt") return (await loadPart(import("./txt.ts"))).openText(file, name);
  if (format === "html") return (await loadPart(import("./html.ts"))).openHtml(file, name);
  if (format === "docx") return (await loadPart(import("./docx.ts"))).openDocx(file, name);
  if (format === "odt") return (await loadPart(import("./odt.ts"))).openOdt(file, name);
  if (format === "rtf") return (await loadPart(import("./rtf.ts"))).openRtf(file, name);
  if (format === "doc") return (await loadPart(import("./doc.ts"))).openDoc(file, name);
  throw new BookError(t("error.unsupported", { name }));
}
