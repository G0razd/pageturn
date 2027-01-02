import type { Chapter } from "../book/types.ts";
import { sameLanguage } from "./language.ts";
import { countMatches } from "./rules.ts";
import { parseRuleSet, type RuleSetData } from "./ruleSetJson.ts";

const files = import.meta.glob<unknown>("../book/fixes/*.json", { eager: true, import: "default" });

export interface BuiltinFix extends RuleSetData {
  id: string;
}

export const BUILTIN_FIXES: BuiltinFix[] = Object.entries(files).map(([path, data]) => ({
  id: path.replace(/^.*\/|\.json$/g, ""),
  ...parseRuleSet(data),
}));

export function suggestedFixes(
  fixes: readonly BuiltinFix[],
  chapters: readonly Chapter[],
  language?: string,
): BuiltinFix[] {
  return fixes.filter(
    (fix) =>
      sameLanguage(fix.language, language) &&
      fix.rules.some((rule) => chapters.some(({ text }) => countMatches(text, rule) > 0)),
  );
}
