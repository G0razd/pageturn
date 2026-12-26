import { runningHeads } from "../book/runningHeads.ts";
import { joinSplitChapters } from "../book/splitChapters.ts";
import type { PagedBook, ReflowBook, TocItem } from "../book/types.ts";
import { escapeHtml } from "./escape.ts";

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
}

function mapToc(items: TocItem[], chapterOf: (unit: number) => number | null): ExportTocItem[] {
  return items.map((item) => ({
    label: item.label,
    chapter: item.target ? chapterOf(item.target.unit) : null,
    anchor: item.target?.anchor,
    children: mapToc(item.children, chapterOf),
  }));
}

function pageParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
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
  };
}

export function pagedExportBook(book: PagedBook, pages: string[]): ExportBook {
  const chapters: ExportChapter[] = [];
  for (let start = 0; start < pages.length; start += PAGES_PER_CHAPTER) {
    const end = Math.min(start + PAGES_PER_CHAPTER, pages.length);
    const html = pages
      .slice(start, end)
      .flatMap(pageParagraphs)
      .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
      .join("\n");
    chapters.push({ title: `${start + 1}-${end}`, html });
  }
  return {
    title: book.title,
    author: book.author,
    language: book.language,
    css: "",
    chapters,
    toc: mapToc(book.toc, (unit) => {
      const chapter = Math.floor(unit / PAGES_PER_CHAPTER);
      return unit >= 0 && chapter < chapters.length ? chapter : null;
    }),
    coverUrl: book.coverUrl,
  };
}

export function tocWithFallback(book: ExportBook): ExportTocItem[] {
  if (book.toc.length) return book.toc;
  return book.chapters.map((chapter, index) => ({ label: chapter.title, chapter: index, children: [] }));
}
