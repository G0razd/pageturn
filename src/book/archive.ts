import { t } from "../i18n/translate.ts";
import { shownPictures } from "./archivePictures.ts";
import { BookError } from "./bookError.ts";
import { isComicPage, openComic } from "./comic.ts";
import { openHtml } from "./html.ts";
import { decodeHtml, decodeText, naturalCompare, reflowOcrPages } from "./text.ts";
import { textBook } from "./txt.ts";
import type { ArchiveEntries, AskPassword, Book } from "./types.ts";

const BOOK_EXTENSIONS = /\.(?:epub|mobi|azw3|azw|prc|fb2|pdf|djvu|djv|cbz|docx|docm|odt|rtf|doc)$/i;
const PAGE_EXTENSIONS = /\.(?:txt|html?)$/i;
const HTML_EXTENSION = /\.html?$/i;
const BOOK_LETTERS = 5000;
const LETTERS_PER_PICTURE = 50;

const extensionOf = (name: string) => /\.[^./]+$/.exec(name)?.[0].toLowerCase() ?? "(none)";
const stem = (name: string) => name.replace(/\.[^.]+$/, "");

function describeContents(names: string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(extensionOf(name), (counts.get(extensionOf(name)) ?? 0) + 1);
  return Array.from(counts, ([extension, count]) => `${count} × ${extension}`).join(", ");
}

const parsePage = (bytes: Uint8Array) => {
  const { body } = new DOMParser().parseFromString(decodeHtml(bytes), "text/html");
  for (const code of Array.from(body.querySelectorAll("script, style, noscript"))) code.remove();
  return body;
};

const pageText = (name: string, bytes: Uint8Array) =>
  HTML_EXTENSION.test(name) ? (parsePage(bytes).textContent ?? "") : decodeText(bytes);

const letterCount = (text: string) => text.match(/\p{L}/gu)?.length ?? 0;

function mainPage(pages: string[], images: string[], entries: ArchiveEntries): string | null {
  const htmlPages = pages.filter((page) => HTML_EXTENSION.test(page));
  const candidates = htmlPages.length ? htmlPages : pages;
  const main = candidates[0];
  if (!main || candidates.length > 1) return null;
  const lettersOf = (page: string) => letterCount(pageText(page, entries.get(page)!));
  const letters = lettersOf(main);
  const others = pages.filter((page) => page !== main).reduce((sum, page) => sum + lettersOf(page), 0);
  if (letters <= others) return null;
  if (letters >= BOOK_LETTERS) return main;
  if (!HTML_EXTENSION.test(main)) return null;
  if (!images.length) return main;
  if (letters < images.length * LETTERS_PER_PICTURE) return null;
  const shown = shownPictures(parsePage(entries.get(main)!), { page: main, entries });
  return shown.size > images.length / 2 ? main : null;
}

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
  const pages = names.filter((entry) => PAGE_EXTENSIONS.test(entry)).sort(naturalCompare);
  const main = mainPage(pages, images, entries);
  if (main && HTML_EXTENSION.test(main))
    return openHtml(new Blob([entries.get(main)!]), name, { page: main, entries });
  if (!main && images.length > names.length / 2) return openComic(entries, name);

  if (main || pages.length > names.length / 2) {
    const text = reflowOcrPages(pages.map((page) => pageText(page, entries.get(page)!)));
    return textBook(text, stem(name) || "Untitled");
  }

  if (names[0] && isComicPage(names[0])) return openComic(entries, name);

  throw new BookError(
    t("error.archiveNoBook", { name, contents: describeContents(names) || t("error.archiveEmpty") }),
  );
}
