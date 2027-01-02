import type { Chapter, ReflowBook, TocItem } from "../book/types.ts";
import { sameLanguage } from "./language.ts";
import {
  applyCompiledRules,
  applyRulesToHtml,
  compileRules,
  countMatches,
  previewMatches,
  textPieces,
  type RulePreview,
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

export function setsForBook(sets: readonly TextRuleSet[], bookId: string | undefined): TextRuleSet[] {
  return sets.filter((set) => set.scope === "all" || (bookId !== undefined && set.bookId === bookId));
}

export const runsInLanguage = (set: TextRuleSet, bookLanguage: string | undefined): boolean =>
  set.scope === "book" || sameLanguage(set.language, bookLanguage);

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

const knownPieces = new WeakMap<Chapter, { html: string; pieces: string[] }>();

function chapterPieces(chapter: Chapter): string[] {
  const known = knownPieces.get(chapter);
  if (known?.html === chapter.html) return known.pieces;
  const pieces = textPieces(chapter.html);
  knownPieces.set(chapter, { html: chapter.html, pieces });
  return pieces;
}

export function countInBook(chapters: readonly Chapter[], rule: TextRule): number {
  if (!compileRules([rule]).length) return 0;
  return countMatches(chapters.flatMap(chapterPieces), rule);
}

export function previewInChapter(
  chapter: Chapter | undefined,
  rules: readonly TextRule[],
  limit: number,
): RulePreview[] {
  if (!chapter || !compileRules(rules).length) return [];
  return previewMatches(chapterPieces(chapter), rules, limit);
}
