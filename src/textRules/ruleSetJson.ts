import type { TextRule, TextRuleSet } from "./rules.ts";

export const RULE_SET_FORMAT = "pageturn-text-rules";
const VERSION = 1;

export interface RuleSetData {
  name: string;
  language: string;
  rules: TextRule[];
}

export class RuleSetJsonError extends Error {}

export function ruleSetData(set: Pick<TextRuleSet, "name" | "language" | "rules">): RuleSetData {
  return {
    name: set.name,
    language: set.language,
    rules: set.rules.map(({ find, replace, regex, caseSensitive }) => ({
      find,
      replace,
      regex,
      caseSensitive,
    })),
  };
}

export function ruleSetToJson(set: Pick<TextRuleSet, "name" | "language" | "rules">): string {
  return JSON.stringify({ format: RULE_SET_FORMAT, version: VERSION, ...ruleSetData(set) }, null, 2);
}

function parseRule(value: unknown): TextRule {
  if (typeof value !== "object" || value === null) throw new RuleSetJsonError("rule is not an object");
  const rule = value as Record<string, unknown>;
  if (typeof rule.find !== "string" || !rule.find) throw new RuleSetJsonError("rule has no find text");
  if (typeof rule.replace !== "string") throw new RuleSetJsonError("rule has no replace text");
  return {
    find: rule.find,
    replace: rule.replace,
    regex: rule.regex === true,
    caseSensitive: rule.caseSensitive !== false,
  };
}

export function parseRuleSet(value: unknown): RuleSetData {
  if (typeof value !== "object" || value === null) throw new RuleSetJsonError("not an object");
  const data = value as Record<string, unknown>;
  if (data.format !== RULE_SET_FORMAT) throw new RuleSetJsonError("not a Pageturn rule set");
  if (!Array.isArray(data.rules) || !data.rules.length) throw new RuleSetJsonError("no rules");
  return {
    name: typeof data.name === "string" ? data.name : "",
    language: typeof data.language === "string" ? data.language : "",
    rules: data.rules.map(parseRule),
  };
}

export function parseRuleSetJson(text: string): RuleSetData {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new RuleSetJsonError("not JSON");
  }
  return parseRuleSet(value);
}
