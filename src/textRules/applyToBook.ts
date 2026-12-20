import type { Chapter, ReflowBook, TocItem } from "../book/types.ts";
import {
  applyCompiledRules,
  applyRulesToHtml,
  compileRules,
  countMatches,
  type TextRule,
  type TextRuleSet,
} from "./rules.ts";

export interface BookText {
  title: string;
  author: string;
  chapters: Chapter[];
  toc: TocItem[];
}

export function bookText(book: ReflowBook): BookText {
  const { title, author, chapters, toc } = book;
  return { title, author, chapters, toc };
}

function sameLanguage(setLanguage: string, bookLanguage?: string): boolean {
  if (!setLanguage || !bookLanguage) return true;
  const primary = (code: string) => code.toLowerCase().split(/[-_]/)[0];
  return primary(setLanguage) === primary(bookLanguage);
}

export function setsForBook(
  sets: readonly TextRuleSet[],
  bookId: string | undefined,
  bookLanguage?: string,
): TextRuleSet[] {
  return sets.filter((set) =>
    set.scope === "book"
      ? bookId !== undefined && set.bookId === bookId
      : sameLanguage(set.language, bookLanguage),
  );
}

export function activeRules(sets: readonly TextRuleSet[]): TextRule[] {
  const ordered = [
    ...sets.filter((set) => set.scope === "all"),
    ...sets.filter((set) => set.scope === "book"),
  ];
  return ordered.filter((set) => set.enabled).flatMap((set) => set.rules);
}

export function applyRulesToBook(base: BookText, rules: readonly TextRule[]): BookText {
  const compiled = compileRules(rules);
  if (!compiled.length) return base;
  const fix = (text: string) => applyCompiledRules(text, compiled);
  const fixToc = (items: TocItem[]): TocItem[] =>
    items.map((item) => ({ ...item, label: fix(item.label), children: fixToc(item.children) }));
  return {
    title: fix(base.title),
    author: fix(base.author),
    chapters: base.chapters.map((chapter) => ({
      ...chapter,
      ...applyRulesToHtml(chapter.html, compiled),
      title: fix(chapter.title),
    })),
    toc: fixToc(base.toc),
  };
}

export function countInBook(chapters: readonly Chapter[], rule: TextRule): number {
  return chapters.reduce((total, chapter) => total + countMatches(chapter.text, rule), 0);
}
