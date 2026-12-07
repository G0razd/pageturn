import { t } from "../i18n/translate.ts";
import { headingText, untitledSection } from "./headings.ts";
import { sanitizeHtml } from "./sanitize.ts";
import { decodeText } from "./text.ts";
import type { Chapter, ReflowBook } from "./types.ts";

const SPLIT_SELECTOR = "h1, h2";

const prefixId = (unit: number, id: string) => `c${unit}-${id}`;

function splitAtHeadings(body: HTMLElement): HTMLElement[] {
  const headings = Array.from(body.querySelectorAll(SPLIT_SELECTOR));
  const pieces: HTMLElement[] = [];
  const bounds: (Element | null)[] = [null, ...headings];
  bounds.forEach((start, index) => {
    const range = document.createRange();
    if (start) range.setStartBefore(start);
    else range.setStart(body, 0);
    const end = bounds[index + 1];
    if (end) range.setEndBefore(end);
    else range.setEnd(body, body.childNodes.length);
    const piece = document.createElement("div");
    piece.append(range.cloneContents());
    pieces.push(piece);
  });
  return pieces.filter(
    (piece, index) => index > 0 || piece.textContent?.trim() || piece.querySelector("img"),
  );
}

function linkChapters(pieces: HTMLElement[]) {
  const owners = new Map<string, number>();
  pieces.forEach((piece, unit) => {
    for (const element of Array.from(piece.querySelectorAll("[id]"))) {
      if (!owners.has(element.id)) owners.set(element.id, unit);
    }
  });
  pieces.forEach((piece, unit) => {
    for (const link of Array.from(piece.querySelectorAll<HTMLAnchorElement>("a[href]"))) {
      const href = link.getAttribute("href")!;
      if (!href.startsWith("#")) {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
        continue;
      }
      const owner = owners.get(href.slice(1));
      if (owner === undefined) {
        link.removeAttribute("href");
        continue;
      }
      const anchor = prefixId(owner, href.slice(1));
      link.setAttribute("href", `#${anchor}`);
      link.setAttribute("data-unit", String(owner));
      link.setAttribute("data-anchor", anchor);
    }
    for (const element of Array.from(piece.querySelectorAll("[id]"))) element.id = prefixId(unit, element.id);
  });
}

export async function openHtml(file: Blob, name: string): Promise<ReflowBook> {
  const doc = new DOMParser().parseFromString(
    decodeText(new Uint8Array(await file.arrayBuffer())),
    "text/html",
  );
  const title = doc.title.trim() || name.replace(/\.[^.]+$/, "") || "Untitled";
  const body = document.createElement("div");
  body.innerHTML = sanitizeHtml(doc.body.innerHTML);
  const pieces = splitAtHeadings(body);
  if (!pieces.length) throw new Error(t("error.emptyHtml"));
  linkChapters(pieces);

  const chapters: Chapter[] = pieces.map((piece, index) => {
    const heading = piece.querySelector(SPLIT_SELECTOR);
    return {
      html: piece.innerHTML,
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
    destroy() {},
  };
}
