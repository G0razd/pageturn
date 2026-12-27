import { runningHeads } from "../book/runningHeads.ts";
import { joinSplitChapters } from "../book/splitChapters.ts";
import type { PageParagraph } from "../book/text.ts";
import type { PagedBook, ReflowBook, TocItem } from "../book/types.ts";
import { plainCopyText } from "../reader/copyText.ts";
import { escapeHtml } from "./escape.ts";
import { blobImageUrls } from "./images.ts";
import { isPicturesOnly } from "./printOptions.ts";
import { pageParagraphs } from "./pageParagraphs.ts";

const PAGES_PER_CHAPTER = 20;

export interface ExportTocItem {
  label: string;
  chapter: number | null;
  anchor?: string;
  children: ExportTocItem[];
}

interface ExportChapter {
  title: string;
  html: string;
  isPageRange?: boolean;
  head?: string;
  repeatsCover?: boolean;
}

export interface ExportBook {
  title: string;
  author: string;
  language?: string;
  css: string;
  chapters: ExportChapter[];
  toc: ExportTocItem[];
  coverUrl?: string;
  pageImages?: string[];
}

function mapToc(items: TocItem[], chapterOf: (unit: number) => number | null): ExportTocItem[] {
  return items.map((item) => ({
    label: item.label,
    chapter: item.target ? chapterOf(item.target.unit) : null,
    anchor: item.target?.anchor,
    children: mapToc(item.children, chapterOf),
  }));
}

export function reflowExportBook(book: ReflowBook): ExportBook {
  const { chapters, chapterOf } = joinSplitChapters(book.chapters);
  const heads = runningHeads(book);
  return {
    title: book.title,
    author: book.author,
    language: book.language,
    css: book.css,
    chapters: chapters.map(({ title, html, firstUnit }, index) => ({
      title: title.trim() || String(index + 1),
      html,
      head: heads[firstUnit],
      repeatsCover: book.chapters[firstUnit]!.repeatsCover,
    })),
    toc: mapToc(book.toc, (unit) => chapterOf[unit] ?? null),
    coverUrl: book.coverUrl,
    pageImages: isPicturesOnly(book.format) ? chapters.flatMap(({ html }) => blobImageUrls(html)) : undefined,
  };
}

const pageAnchor = (page: number) => `page-${page + 1}`;

const tocPages = (items: TocItem[]): number[] =>
  items.flatMap((item) => [...(item.target ? [item.target.unit] : []), ...tocPages(item.children)]);

function paragraphHtml({ text, pageStarts }: PageParagraph, anchored: Set<number>): string {
  let html = "";
  let done = 0;
  for (const { page, offset } of pageStarts.filter((start) => anchored.has(start.page))) {
    html += `${escapeHtml(text.slice(done, offset))}<a id="${pageAnchor(page)}"></a>`;
    done = offset;
  }
  return `<p>${html}${escapeHtml(text.slice(done))}</p>`;
}

export function pagedExportBook(book: PagedBook, pages: string[]): ExportBook {
  const paragraphs = pageParagraphs(pages);
  const textPages = paragraphs
    .flatMap(({ pageStarts }) => pageStarts.map(({ page }) => page))
    .sort((a, b) => a - b);
  const textPageFrom = (unit: number) => (unit < 0 ? undefined : textPages.find((page) => page >= unit));
  const anchored = new Set(tocPages(book.toc).flatMap((unit) => textPageFrom(unit) ?? []));
  const parts: { start: number; end: number; html: string[] }[] = [];
  const partOfPage: number[] = [];
  for (let start = 0; start < pages.length; start += PAGES_PER_CHAPTER) {
    const end = Math.min(start + PAGES_PER_CHAPTER, pages.length);
    const inside = (page: number) => page >= start && page < end;
    const html = paragraphs
      .filter(({ page }) => inside(page))
      .map((paragraph) => paragraphHtml(paragraph, anchored));
    if (!html.length && textPages.some(inside)) parts[parts.length - 1]!.end = end;
    else parts.push({ start, end, html });
    for (let page = start; page < end; page++) partOfPage[page] = parts.length - 1;
  }
  const mapPages = (items: TocItem[]): ExportTocItem[] =>
    items.map(({ label, target, children }) => {
      const page = target ? textPageFrom(target.unit) : undefined;
      return {
        label,
        chapter: target ? (partOfPage[target.unit] ?? null) : null,
        anchor: page === undefined ? undefined : pageAnchor(page),
        children: mapPages(children),
      };
    });
  return {
    title: book.title,
    author: book.author,
    language: book.language,
    css: "",
    chapters: parts.map(({ start, end, html }) => ({
      title: `${start + 1}-${end}`,
      html: html.join("\n"),
      isPageRange: true,
    })),
    toc: mapPages(book.toc),
    coverUrl: book.coverUrl,
  };
}

export function titlesInText({ title, chapters }: ExportBook): string[] {
  const bookTitle = plainCopyText(title);
  return chapters.map((chapter, index) => {
    const chapterTitle = plainCopyText(chapter.title);
    return chapter.isPageRange || (index === 0 && chapterTitle === bookTitle) ? "" : chapterTitle;
  });
}

export function tocWithFallback(book: ExportBook): ExportTocItem[] {
  if (book.toc.length) return book.toc;
  return book.chapters.map((chapter, index) => ({ label: chapter.title, chapter: index, children: [] }));
}
