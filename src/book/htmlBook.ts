import { BookError } from "./bookError.ts";
import { headingText, untitledSection } from "./headings.ts";
import { sanitizeHtml } from "./sanitize.ts";
import type { Chapter, ReflowBook, TocItem } from "./types.ts";

const prefixId = (unit: number, id: string) => `c${unit}-${id}`;

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6];
const TOC_DEPTH = 3;

export const DOCUMENT_TITLE_CLASS = "pt-doc-title";

const DOCUMENT_CSS = [
  ".book-content td, .book-content th { border: 1px solid currentColor; padding: 0.25em 0.5em; vertical-align: top; }",
  ".book-content table { margin: 0.8em 0; }",
  `.book-content .${DOCUMENT_TITLE_CLASS} { text-align: center; }`,
  ".book-content .pt-doc-subtitle { text-align: center; font-style: italic; }",
  ".book-content .pt-doc-notes { border-top: 1px solid currentColor; margin-top: 2em; padding-top: 0.5em; font-size: 0.9em; }",
  ".book-content math { max-width: 100%; overflow: auto hidden; }",
].join("\n");

export function splitAtHeadings(body: HTMLElement, selector: string): HTMLElement[] {
  const headings = Array.from(body.querySelectorAll(selector));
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

const PLACE_PREFIX = "pt-";

function headingAfter(anchor: Element, selector: string): Element | null {
  if (anchor.textContent?.trim()) return null;
  let next = anchor.nextSibling;
  while (next && next.nodeType !== Node.ELEMENT_NODE && !next.textContent?.trim()) next = next.nextSibling;
  return next instanceof Element && next.matches(selector) ? next : null;
}

export function keepPlaces(body: HTMLElement, headings: string) {
  const places = new Map<string, string>();
  for (const element of Array.from(body.querySelectorAll("[id]"))) {
    const id = element.getAttribute("id")!;
    if (!places.has(id)) places.set(id, PLACE_PREFIX + id);
    element.setAttribute("id", PLACE_PREFIX + id);
  }
  for (const anchor of Array.from(body.querySelectorAll("a[name]"))) {
    const name = anchor.getAttribute("name")!;
    if (!anchor.hasAttribute("id")) anchor.setAttribute("id", PLACE_PREFIX + name);
    if (!places.has(name)) places.set(name, anchor.getAttribute("id")!);
    headingAfter(anchor, headings)?.prepend(anchor);
  }
  for (const link of Array.from(body.querySelectorAll('a[href^="#"]'))) {
    const place = places.get(link.getAttribute("href")!.slice(1));
    if (place) link.setAttribute("href", `#${place}`);
  }
}

export function linkChapters(pieces: HTMLElement[]) {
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

const headingSelector = (level: number) => `h${level}:not(.${DOCUMENT_TITLE_CLASS})`;

const levelOf = (element: Element) => Number(element.tagName.slice(1));

function topLevel(body: HTMLElement): number | null {
  return HEADING_LEVELS.find((level) => body.querySelector(headingSelector(level))) ?? null;
}

function nestToc(entries: { level: number; item: TocItem }[]): TocItem[] {
  const root: TocItem[] = [];
  const stack: { level: number; item: TocItem }[] = [];
  for (const entry of entries) {
    while (stack.length && stack[stack.length - 1]!.level >= entry.level) stack.pop();
    (stack.length ? stack[stack.length - 1]!.item.children : root).push(entry.item);
    stack.push(entry);
  }
  return root;
}

export interface DocumentMeta {
  format: ReflowBook["format"];
  title: string;
  author: string;
  language?: string;
  coverUrl?: string;
  notice?: string;
  urls?: string[];
}

export function documentBook(html: string, meta: DocumentMeta, emptyMessage: string): ReflowBook {
  const body = document.createElement("div");
  body.innerHTML = sanitizeHtml(html);
  const top = topLevel(body);
  const splitLevels = top === null ? [] : [top, top + 1].filter((level) => level <= 6);
  const tocLevels = top === null ? [] : HEADING_LEVELS.slice(top - 1, top - 1 + TOC_DEPTH);
  const tocHeadings = (root: HTMLElement) =>
    tocLevels.length ? Array.from(root.querySelectorAll(tocLevels.map(headingSelector).join(", "))) : [];
  tocHeadings(body).forEach((heading, index) => {
    if (!heading.id) heading.id = `pt-h${index + 1}`;
  });
  const pieces = splitLevels.length
    ? splitAtHeadings(body, splitLevels.map(headingSelector).join(", "))
    : body.textContent?.trim() || body.querySelector("img")
      ? [body]
      : [];
  if (!pieces.length) throw new BookError(emptyMessage);
  linkChapters(pieces);

  const entries: { level: number; item: TocItem }[] = [];
  const chapters: Chapter[] = pieces.map((piece, unit) => {
    const headings = tocHeadings(piece);
    const lead = headings[0] && splitLevels.includes(levelOf(headings[0])) ? headings[0] : null;
    const title = (lead && headingText(lead)) || (unit === 0 ? meta.title : untitledSection(unit + 1));
    if (!lead) entries.push({ level: top ?? 1, item: { label: title, target: { unit }, children: [] } });
    for (const heading of headings) {
      const label = headingText(heading);
      if (!label) continue;
      const target = heading === lead ? { unit } : { unit, anchor: heading.id };
      entries.push({ level: levelOf(heading), item: { label, target, children: [] } });
    }
    return { html: piece.innerHTML, text: piece.textContent ?? "", title };
  });
  const urls = meta.urls ?? [];
  return {
    kind: "reflow",
    format: meta.format,
    title: meta.title,
    author: meta.author,
    language: meta.language,
    coverUrl: meta.coverUrl,
    notice: meta.notice,
    css: DOCUMENT_CSS,
    chapters,
    toc: nestToc(entries),
    destroy() {
      for (const url of urls) URL.revokeObjectURL(url);
    },
  };
}
