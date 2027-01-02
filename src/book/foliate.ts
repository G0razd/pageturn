import type {
  FoliateBook,
  FoliateMetadata,
  FoliateSection,
  FoliateText,
  FoliateTocItem,
} from "foliate-js/mobi.js";
import { t } from "../i18n/translate.ts";
import { inlineBookRem } from "./bookRem.ts";
import { unwrapCharacterData } from "./characterData.ts";
import { HEADING_SELECTOR, headingText, untitledSection } from "./headings.ts";
import { markCoverPage } from "./coverPage.ts";
import { sheetReader } from "./cssImports.ts";
import { inRootDirection } from "./rootDirection.ts";
import { ownClass, ownUnits, type BookSheet } from "./rootReach.ts";
import { sanitizeHtml, scopeBookStyles } from "./sanitize.ts";
import type { Chapter, ReflowBook, Target, TocItem } from "./types.ts";

const BOOK_SCOPE = ".book-content";
const PAGE_SCOPE = ":is(.pt-book-area, .pt-scroll)";

type FinishSection = (doc: Document) => void | Promise<void>;

const parser = () => new DOMParser();

function parseSection(markup: string): Document {
  const xhtml = parser().parseFromString(markup, "application/xhtml+xml");
  if (!xhtml.querySelector("parsererror") && xhtml.body) {
    unwrapCharacterData(xhtml.body);
    return xhtml;
  }
  return parser().parseFromString(markup, "text/html");
}

function missingChapter(): Document {
  const doc = parser().parseFromString("<p></p>", "text/html");
  doc.querySelector("p")!.textContent = t("book.missingChapter");
  return doc;
}

const internalHref = (book: FoliateBook, section: FoliateSection, href: string): string | null => {
  if (book.isExternal(href) || (href.startsWith("#") && !section.resolveHref)) return null;
  return section.resolveHref ? section.resolveHref(href) : href;
};

function linkedHrefs(book: FoliateBook, section: FoliateSection, doc: Document): string[] {
  return Array.from(doc.querySelectorAll("a[href]")).flatMap(
    (link) => internalHref(book, section, link.getAttribute("href")!) ?? [],
  );
}

const tocHrefs = (items: FoliateTocItem[] | undefined): string[] =>
  (items ?? []).flatMap((item) => [...(item.href ? [item.href] : []), ...tocHrefs(item.subitems)]);

async function sectionOf(book: FoliateBook, href: string): Promise<number> {
  try {
    return (await book.resolveHref(href))?.index ?? -1;
  } catch {
    return -1;
  }
}

async function loadSection(section: FoliateSection, finish?: FinishSection): Promise<Document | null> {
  if (!section.load) return null;
  const url = await section.load();
  if (!url) return missingChapter();
  const doc = parseSection(await (await fetch(url)).text());
  await finish?.(doc);
  return doc;
}

async function loadSectionDocuments(book: FoliateBook, finish?: FinishSection) {
  const { sections } = book;
  const docs: (Document | null)[] = [];
  for (const section of sections)
    docs.push(section.linear === "no" ? null : await loadSection(section, finish));

  if (sections.some(({ linear, load }) => linear === "no" && load)) {
    const hrefs = docs.flatMap((doc, index) => (doc ? linkedHrefs(book, sections[index]!, doc) : []));
    hrefs.push(...tocHrefs(book.toc));
    for (const href of hrefs) {
      const index = await sectionOf(book, href);
      const section = sections[index];
      if (!section || docs[index]) continue;
      const doc = await loadSection(section, finish);
      docs[index] = doc;
      if (doc) hrefs.push(...linkedHrefs(book, section, doc));
    }
  }

  const isAside = (index: number) => sections[index]!.linear === "no";
  const all = [...docs.keys()];
  const order = [...all.filter((index) => !isAside(index)), ...all.filter(isAside)];
  return { docs, order };
}

async function collectSheets(docs: Document[]): Promise<BookSheet[]> {
  const { read, expand } = sheetReader(async (url) => (await fetch(url)).text());
  const sheets = new Map<string, BookSheet>();
  const add = (css: string, unit: number) => {
    const sheet = sheets.get(css) ?? { css, units: [] };
    if (sheet.units.at(-1) !== unit) sheet.units.push(unit);
    sheets.set(css, sheet);
  };
  for (const [unit, doc] of docs.entries()) {
    for (const link of Array.from(doc.querySelectorAll<HTMLLinkElement>("link[rel~='stylesheet'][href]"))) {
      const href = link.getAttribute("href")!;
      if (!href.startsWith("blob:")) continue;
      add(await read(href), unit);
    }
    for (const style of Array.from(doc.querySelectorAll("style")))
      add(await expand(style.textContent ?? ""), unit);
  }
  return [...sheets.values()];
}

class AnchorRegistry {
  private next = 0;

  mark(element: Element): Element {
    if (!element.id) element.id = `pt${this.next++}`;
    return element;
  }
}

async function resolve(
  book: FoliateBook,
  docs: (Document | null)[],
  units: Map<number, number>,
  registry: AnchorRegistry,
  href: string,
): Promise<{ unit: number; element: Element | null } | null> {
  try {
    const resolved = await book.resolveHref(href);
    if (!resolved || resolved.index < 0) return null;
    const unit = units.get(resolved.index);
    const doc = docs[resolved.index];
    if (unit === undefined || !doc) return null;
    const element = resolved.anchor(doc);
    return { unit, element: element instanceof Element ? registry.mark(element) : null };
  } catch {
    return null;
  }
}

const prefixId = (unit: number, id: string) => `c${unit}-${id}`;

function headingTitle(body: HTMLElement, fallback: string): string {
  for (const heading of Array.from(body.querySelectorAll(HEADING_SELECTOR))) {
    const text = headingText(heading);
    if (text) return text;
  }
  return fallback;
}

function fallbackToc(chapters: Chapter[]): TocItem[] {
  return chapters.map((chapter, unit) => ({ label: chapter.title, target: { unit }, children: [] }));
}

function textOf(value: FoliateText | undefined): string {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  return (Object.values(value)[0] ?? "").trim();
}

function authorsOf(metadata: FoliateMetadata): string {
  const authors = metadata.author ?? [];
  return (Array.isArray(authors) ? authors : [authors])
    .map((author) => (typeof author === "string" ? author : textOf(author.name)))
    .filter(Boolean)
    .join(", ");
}

const languageOf = (metadata: FoliateMetadata) =>
  Array.isArray(metadata.language) ? metadata.language[0] : metadata.language;

export async function reflowBook(
  book: FoliateBook,
  format: ReflowBook["format"],
  finish?: FinishSection,
): Promise<ReflowBook> {
  const { docs, order } = await loadSectionDocuments(book, finish);
  const units = new Map<number, number>();
  for (const index of order) if (docs[index]?.body) units.set(index, units.size);
  const unitDocs = [...units.keys()].map((index) => docs[index]!);

  const registry = new AnchorRegistry();
  const linkTargets = new Map<HTMLAnchorElement, { unit: number; element: Element | null }>();
  for (const [index, doc] of docs.entries()) {
    if (!doc) continue;
    const section = book.sections[index]!;
    for (const link of Array.from(doc.querySelectorAll<HTMLAnchorElement>("a[href]"))) {
      const href = link.getAttribute("href")!;
      const full = internalHref(book, section, href);
      if (full === null) continue;
      const resolved = await resolve(book, docs, units, registry, full);
      if (resolved) linkTargets.set(link, resolved);
      else link.removeAttribute("href");
    }
  }

  const tocTargets = new Map<FoliateTocItem, { unit: number; element: Element | null }>();
  const walkToc = async (items: FoliateTocItem[] | undefined) => {
    for (const item of items ?? []) {
      if (item.href) {
        const resolved = await resolve(book, docs, units, registry, item.href);
        if (resolved) tocTargets.set(item, resolved);
      }
      await walkToc(item.subitems);
    }
  };
  await walkToc(book.toc);

  const { textScale, rem, ...styles } = scopeBookStyles(
    await collectSheets(unitDocs),
    unitDocs,
    BOOK_SCOPE,
    PAGE_SCOPE,
  );
  const styledAlone = ownUnits(Object.values(styles).join("\n"));

  const finalTarget = (resolved: { unit: number; element: Element | null }): Target =>
    resolved.element ? { unit: resolved.unit, anchor: resolved.element.id } : { unit: resolved.unit };

  for (const [index, doc] of docs.entries()) {
    const unit = units.get(index);
    if (!doc || unit === undefined) continue;
    for (const element of Array.from(doc.body.querySelectorAll("[id]")))
      element.id = prefixId(unit, element.id);
    for (const element of Array.from(doc.body.querySelectorAll("a[name]"))) {
      if (!element.id) element.id = prefixId(unit, element.getAttribute("name")!);
    }
  }

  for (const [link, resolved] of linkTargets) {
    const target = finalTarget(resolved);
    link.setAttribute("href", `#${target.anchor ?? `c${target.unit}`}`);
    link.setAttribute("data-unit", String(target.unit));
    if (target.anchor) link.setAttribute("data-anchor", target.anchor);
  }
  for (const doc of docs) {
    if (!doc) continue;
    for (const link of Array.from(doc.querySelectorAll<HTMLAnchorElement>("a[href]"))) {
      const href = link.getAttribute("href")!;
      if (book.isExternal(href)) {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
      } else if (href.startsWith("#") && !link.hasAttribute("data-unit")) {
        const unit = units.get(docs.indexOf(doc));
        link.setAttribute("href", `#${prefixId(unit ?? 0, href.slice(1))}`);
        link.setAttribute("data-unit", String(unit ?? 0));
        link.setAttribute("data-anchor", prefixId(unit ?? 0, href.slice(1)));
      }
    }
  }

  const chapters: Chapter[] = [];
  for (const [unit, doc] of unitDocs.entries()) {
    const content = inlineBookRem(sanitizeHtml(doc.body.innerHTML), rem);
    const styled = styledAlone.has(unit)
      ? `<article class="${ownClass(unit)}">${content}</article>`
      : content;
    const html = inRootDirection(styled, doc);
    const holder = document.createElement("div");
    holder.innerHTML = html;
    chapters.push({
      html,
      text: holder.textContent ?? "",
      title: headingTitle(holder, untitledSection(chapters.length + 1)),
    });
  }

  const mapToc = (items: FoliateTocItem[] | undefined): TocItem[] =>
    (items ?? []).map((item) => {
      const resolved = tocTargets.get(item);
      return {
        label: (item.label ?? "").replace(/\s+/g, " ").trim() || "Untitled",
        target: resolved ? finalTarget(resolved) : null,
        children: mapToc(item.subitems),
      };
    });
  const toc = book.toc?.length ? mapToc(book.toc) : fallbackToc(chapters);

  const cover = (await book.getCover().catch(() => undefined)) ?? undefined;
  const coverUrl = cover ? URL.createObjectURL(cover) : undefined;
  const { metadata } = book;

  return {
    kind: "reflow",
    format,
    title: textOf(metadata.title) || "Untitled",
    author: authorsOf(metadata),
    language: languageOf(metadata),
    coverUrl,
    ...styles,
    textScale,
    chapters: await markCoverPage(chapters, cover),
    toc,
    destroy() {
      if (coverUrl) URL.revokeObjectURL(coverUrl);
      book.destroy();
    },
  };
}
