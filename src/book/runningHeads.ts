import { isUntitled } from "./headings.ts";
import type { TocItem } from "./types.ts";

interface TitledBook {
  title: string;
  chapters: { title: string }[];
  toc: TocItem[];
}

export function runningHeads(book: TitledBook): string[] {
  const fromToc = new Map<number, string>();
  const walk = (items: TocItem[]) => {
    for (const item of items) {
      if (item.target && !isUntitled(item.label) && !fromToc.has(item.target.unit))
        fromToc.set(item.target.unit, item.label);
      walk(item.children);
    }
  };
  walk(book.toc);
  let last = book.title;
  return book.chapters.map((chapter, unit) => {
    const title = fromToc.get(unit) ?? (isUntitled(chapter.title) ? last : chapter.title);
    last = title;
    return title;
  });
}
