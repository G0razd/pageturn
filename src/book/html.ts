import { t } from "../i18n/translate.ts";
import { embedPictures, type PageFolder } from "./archivePictures.ts";
import { BookError } from "./bookError.ts";
import { headingText, untitledSection } from "./headings.ts";
import { keepPlaces, linkChapters, splitAtHeadings } from "./htmlBook.ts";
import { inRootDirection } from "./rootDirection.ts";
import { sanitizeHtml } from "./sanitize.ts";
import { decodeHtml } from "./text.ts";
import type { Chapter, ReflowBook } from "./types.ts";

const SPLIT_SELECTOR = "h1, h2";

export async function openHtml(file: Blob, name: string, folder?: PageFolder): Promise<ReflowBook> {
  const doc = new DOMParser().parseFromString(
    decodeHtml(new Uint8Array(await file.arrayBuffer())),
    "text/html",
  );
  const title = doc.title.trim() || name.replace(/\.[^.]+$/, "") || "Untitled";
  const urls = folder ? embedPictures(doc.body, folder) : [];
  keepPlaces(doc.body, SPLIT_SELECTOR);
  const body = document.createElement("div");
  body.innerHTML = sanitizeHtml(doc.body.innerHTML);
  const pieces = splitAtHeadings(body, SPLIT_SELECTOR);
  if (!pieces.length) throw new BookError(t("error.emptyHtml"));
  linkChapters(pieces);

  const chapters: Chapter[] = pieces.map((piece, index) => {
    const heading = piece.querySelector(SPLIT_SELECTOR);
    return {
      html: inRootDirection(piece.innerHTML, doc),
      text: piece.textContent ?? "",
      title: (heading && headingText(heading)) || (index === 0 ? title : untitledSection(index + 1)),
    };
  });
  return {
    kind: "reflow",
    format: "html",
    title,
    author: "",
    language: doc.documentElement.lang || undefined,
    css: "",
    chapters,
    toc: chapters.map((chapter, unit) => ({ label: chapter.title, target: { unit }, children: [] })),
    destroy() {
      for (const url of urls) URL.revokeObjectURL(url);
    },
  };
}
