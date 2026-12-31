import type { RuleSetData } from "./ruleSetJson.ts";
import { emptyRule, type TextRuleSet } from "./rules.ts";

export function primaryLanguage(language?: string): string {
  return language?.toLowerCase().split(/[-_]/)[0] ?? "";
}

export function newRuleSet(id: string, bookId: string | undefined, language?: string): TextRuleSet {
  return {
    id,
    name: "",
    language: primaryLanguage(language),
    scope: bookId ? "book" : "all",
    bookId,
    enabled: false,
    rules: [emptyRule()],
  };
}

export function withScope(
  set: TextRuleSet,
  scope: TextRuleSet["scope"],
  bookId: string | undefined,
): TextRuleSet {
  return scope === "book" && bookId ? { ...set, scope, bookId } : { ...set, scope: "all", bookId: undefined };
}

export function ruleSetFromData(
  data: RuleSetData,
  id: string,
  bookId: string | undefined,
  language?: string,
): TextRuleSet {
  return {
    ...newRuleSet(id, bookId, language),
    name: data.name,
    language: data.language || primaryLanguage(language),
    rules: data.rules,
  };
}

export function cleanRuleSet(set: TextRuleSet): TextRuleSet {
  return { ...set, rules: set.rules.filter((rule) => rule.find) };
}

const content = ({ name, language, scope, rules }: TextRuleSet) =>
  JSON.stringify([
    name,
    language,
    scope,
    rules
      .filter((rule) => rule.find || rule.replace)
      .map(({ find, replace, regex, caseSensitive }) => [find, replace, regex, caseSensitive]),
  ]);

export const hasChanges = (draft: TextRuleSet, origin: TextRuleSet): boolean =>
  content(draft) !== content(origin);

export function upsertRuleSet(sets: readonly TextRuleSet[], set: TextRuleSet): TextRuleSet[] {
  return sets.some((existing) => existing.id === set.id)
    ? sets.map((existing) => (existing.id === set.id ? set : existing))
    : [...sets, set];
}

export function putBack(
  sets: readonly TextRuleSet[],
  set: TextRuleSet,
  order: readonly string[],
): TextRuleSet[] {
  return upsertRuleSet(sets, set).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

export function initialDraft(
  sets: readonly TextRuleSet[],
  id: string,
  bookId: string | undefined,
  language?: string,
): TextRuleSet {
  return (
    sets.find((set) => set.scope === "book" && set.bookId === bookId) ?? newRuleSet(id, bookId, language)
  );
}
