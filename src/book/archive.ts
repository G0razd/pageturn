import { t } from "../i18n/translate.ts";
import { BookError } from "./bookError.ts";
import { isComicPage, openComic } from "./comic.ts";
import { decodeHtml, decodeText, naturalCompare, reflowOcrPages } from "./text.ts";
import { textBook } from "./txt.ts";
import type { ArchiveEntries, AskPassword, Book } from "./types.ts";

const BOOK_EXTENSIONS = /\.(?:epub|mobi|azw3|azw|prc|fb2|pdf|djvu|djv|cbz|docx|docm|odt|rtf|doc)$/i;
const PAGE_EXTENSIONS = /\.(?:txt|html?)$/i;
const HTML_EXTENSION = /\.html?$/i;

const extensionOf = (name: string) => /\.[^./]+$/.exec(name)?.[0].toLowerCase() ?? "(none)";
const stem = (name: string) => name.replace(/\.[^.]+$/, "");

function describeContents(names: string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(extensionOf(name), (counts.get(extensionOf(name)) ?? 0) + 1);
  return Array.from(counts, ([extension, count]) => `${count} × ${extension}`).join(", ");
}

const pageText = (name: string, bytes: Uint8Array) =>
  HTML_EXTENSION.test(name)
    ? (new DOMParser().parseFromString(decodeHtml(bytes), "text/html").body.textContent ?? "")
    : decodeText(bytes);

export async function openArchive(
  entries: ArchiveEntries,
  name: string,
  askPassword?: AskPassword,
): Promise<Book> {
  const names = Array.from(entries.keys()).filter(
    (entry) => !entry.split("/").some((part) => part.startsWith(".")),
  );
  const books = names
    .filter((entry) => BOOK_EXTENSIONS.test(entry))
    .sort((a, b) => entries.get(b)!.length - entries.get(a)!.length);
  if (books[0]) {
    const { openBook } = await import("./open.ts");
    return openBook(new Blob([entries.get(books[0])!]), books[0].replace(/^.*\//, ""), askPassword);
  }

  const images = names.filter(isComicPage);
  if (images.length > names.length / 2) return openComic(entries, name);

  const pages = names.filter((entry) => PAGE_EXTENSIONS.test(entry)).sort(naturalCompare);
  if (pages.length > names.length / 2) {
    const text = reflowOcrPages(pages.map((page) => pageText(page, entries.get(page)!)));
    return textBook(text, stem(name) || "Untitled");
  }

  throw new BookError(
    t("error.archiveNoBook", { name, contents: describeContents(names) || t("error.archiveEmpty") }),
  );
}
