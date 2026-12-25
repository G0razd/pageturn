import type { FoliateBook, FoliateMetadata, FoliateText, FoliateTocItem } from "foliate-js/mobi.js";
import { t } from "../i18n/translate.ts";
import { HEADING_SELECTOR, headingText, untitledSection } from "./headings.ts";
import { markCoverPage } from "./coverPage.ts";
import { bookTextScale, sanitizeHtml, scopeColors, scopeCss, scopeFonts, scopeLines } from "./sanitize.ts";
import type { Chapter, ReflowBook, Target, TocItem } from "./types.ts";

const BOOK_SCOPE = ".book-content";
const PAGE_SCOPE = ":is(.pt-book-area, .pt-scroll)";

const parser = () => new DOMParser();

function parseSection(markup: string): Document {
  const xhtml = parser().parseFromString(markup, "application/xhtml+xml");
  if (!xhtml.querySelector("parsererror") && xhtml.body) return xhtml;
  return parser().parseFromString(markup, "text/html");
}

function missingChapter(): Document {
  const doc = parser().parseFromString("<p></p>", "text/html");
  doc.querySelector("p")!.textContent = t("book.missingChapter");
  return doc;
}

async function loadSectionDocuments(book: FoliateBook): Promise<(Document | null)[]> {
  const docs: (Document | null)[] = [];
  for (const section of book.sections) {
    if (!section.load || section.linear === "no") {
      docs.push(null);
      continue;
    }
    const url = await section.load();
    docs.push(url ? parseSection(await (await fetch(url)).text()) : missingChapter());
  }
  return docs;
}

async function collectCss(docs: (Document | null)[]): Promise<string> {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const doc of docs) {
    if (!doc) continue;
    for (const link of Array.from(doc.querySelectorAll<HTMLLinkElement>("link[rel~='stylesheet'][href]"))) {
      const href = link.getAttribute("href")!;
      if (seen.has(href) || !href.startsWith("blob:")) continue;
      seen.add(href);
      parts.push(await (await fetch(href)).text());
    }
    for (const style of Array.from(doc.querySelectorAll("style"))) {
      const text = style.textContent ?? "";
      if (seen.has(text)) continue;
      seen.add(text);
      parts.push(text);
    }
  }
  return parts.join("\n");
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

export async function reflowBook(book: FoliateBook, format: ReflowBook["format"]): Promise<ReflowBook> {
  const docs = await loadSectionDocuments(book);
  const units = new Map<number, number>();
  docs.forEach((doc, index) => {
    if (doc?.body) units.set(index, units.size);
  });

  const registry = new AnchorRegistry();
  const linkTargets = new Map<HTMLAnchorElement, { unit: number; element: Element | null }>();
  for (const [index, doc] of docs.entries()) {
    if (!doc) continue;
    const section = book.sections[index];
    for (const link of Array.from(doc.querySelectorAll<HTMLAnchorElement>("a[href]"))) {
      const href = link.getAttribute("href")!;
      if (book.isExternal(href)) continue;
      if (href.startsWith("#") && !section?.resolveHref) continue;
      const full = section?.resolveHref ? section.resolveHref(href) : href;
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

  const publisherCss = await collectCss(docs);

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
  for (const doc of docs) {
    if (!doc?.body) continue;
    const html = sanitizeHtml(doc.body.innerHTML);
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
    css: scopeCss(publisherCss, BOOK_SCOPE),
    colorCss: scopeColors(publisherCss, BOOK_SCOPE, PAGE_SCOPE),
    fontCss: scopeFonts(publisherCss, BOOK_SCOPE),
    lineCss: scopeLines(publisherCss, BOOK_SCOPE),
    textScale: bookTextScale(publisherCss),
    chapters: await markCoverPage(chapters, cover),
    toc,
    destroy() {
      if (coverUrl) URL.revokeObjectURL(coverUrl);
      book.destroy();
    },
  };
}
