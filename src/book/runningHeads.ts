import { isUntitled, isWrapperHeading } from "./headings.ts";
import type { TocItem } from "./types.ts";

interface TitledBook {
  title: string;
  chapters: { title: string; continued?: boolean }[];
  toc: TocItem[];
}

export function runningHeads(book: TitledBook): string[] {
  const fromToc = new Map<number, string>();
  const walk = (items: TocItem[]) => {
    for (const { label, target, children } of items) {
      if (target && !isUntitled(label) && !isWrapperHeading(label) && !fromToc.has(target.unit))
        fromToc.set(target.unit, label);
      walk(children);
    }
  };
  walk(book.toc);
  let last = book.title;
  return book.chapters.map(({ title, continued }, unit) => {
    const own = continued || isUntitled(title) ? last : isWrapperHeading(title) ? book.title : title;
    last = fromToc.get(unit) ?? own;
    return last;
  });
}

export type PageHeading = readonly [page: number, text: string];

export interface HeadSource {
  title: string;
  fallback: readonly string[];
  headings: readonly (readonly PageHeading[])[];
  continued: readonly boolean[];
}

export function headOnPage(source: HeadSource, unit: number, page: number): string {
  const heading = source.headings[unit]?.filter(([at]) => at <= page).at(-1)?.[1];
  if (heading !== undefined) return isWrapperHeading(heading) ? source.title : heading;
  if (source.continued[unit] && unit > 0) return headOnPage(source, unit - 1, Infinity);
  return source.fallback[unit] ?? source.title;
}

export interface HeadPlace {
  title: string;
  author: string;
  chapter: string;
  spread: boolean;
  left: boolean;
}

export function pageHead({ title, author, chapter, spread, left }: HeadPlace): string {
  if (!spread) return chapter;
  if (left) return title;
  return chapter === title ? author || title : chapter;
}
