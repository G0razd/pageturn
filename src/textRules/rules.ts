export interface TextRule {
  find: string;
  replace: string;
  regex: boolean;
  caseSensitive: boolean;
}

export type RuleScope = "book" | "all";

export interface TextRuleSet {
  id: string;
  name: string;
  language: string;
  scope: RuleScope;
  bookId?: string;
  enabled: boolean;
  rules: TextRule[];
}

export interface RulePreview {
  before: string;
  after: string;
}

export type CompiledRule = { pattern: RegExp; replace: string; literal: boolean } | null;

const PREVIEW_CONTEXT = 24;
const SPECIAL = /[.*+?^${}()|[\]\\]/g;

export function emptyRule(): TextRule {
  return { find: "", replace: "", regex: false, caseSensitive: true };
}

export function ruleError(rule: TextRule): string | null {
  if (!rule.regex || !rule.find) return null;
  try {
    new RegExp(rule.find, "u");
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export function compileRule(rule: TextRule): CompiledRule {
  if (!rule.find || ruleError(rule)) return null;
  const source = rule.regex ? rule.find : rule.find.replace(SPECIAL, "\\$&");
  const flags = `gu${rule.caseSensitive ? "" : "i"}`;
  return { pattern: new RegExp(source, flags), replace: rule.replace, literal: !rule.regex };
}

function applyCompiled(text: string, compiled: NonNullable<CompiledRule>): string {
  compiled.pattern.lastIndex = 0;
  return compiled.literal
    ? text.replace(compiled.pattern, () => compiled.replace)
    : text.replace(compiled.pattern, compiled.replace);
}

export function compileRules(rules: readonly TextRule[]): NonNullable<CompiledRule>[] {
  return rules.map(compileRule).filter((compiled) => compiled !== null);
}

export function applyCompiledRules(text: string, compiled: readonly NonNullable<CompiledRule>[]): string {
  return compiled.reduce(applyCompiled, text);
}

export function applyRules(text: string, rules: readonly TextRule[]): string {
  return applyCompiledRules(text, compileRules(rules));
}

function textNodes(root: Node): Text[] {
  const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  return nodes;
}

export function applyRulesToHtml(
  html: string,
  compiled: readonly NonNullable<CompiledRule>[],
): { html: string; text: string } {
  const template = document.createElement("template");
  template.innerHTML = html;
  if (!compiled.length) return { html, text: template.content.textContent ?? "" };
  let changed = false;
  for (const node of textNodes(template.content)) {
    const next = applyCompiledRules(node.data, compiled);
    if (next !== node.data) {
      node.data = next;
      changed = true;
    }
  }
  return {
    html: changed ? template.innerHTML : html,
    text: template.content.textContent ?? "",
  };
}

export function countMatches(text: string, rule: TextRule): number {
  const compiled = compileRule(rule);
  if (!compiled) return 0;
  compiled.pattern.lastIndex = 0;
  let count = 0;
  for (const match of text.matchAll(compiled.pattern)) if (match[0] !== "") count++;
  return count;
}

export function previewMatches(text: string, rules: readonly TextRule[], limit: number): RulePreview[] {
  const compiled = compileRules(rules);
  const previews: RulePreview[] = [];
  for (const rule of compiled) {
    rule.pattern.lastIndex = 0;
    for (const match of text.matchAll(rule.pattern)) {
      if (previews.length >= limit) return previews;
      if (match[0] === "") continue;
      const start = Math.max(0, match.index - PREVIEW_CONTEXT);
      const end = Math.min(text.length, match.index + match[0].length + PREVIEW_CONTEXT);
      const before = text.slice(start, end);
      previews.push({ before, after: applyCompiledRules(before, compiled) });
    }
  }
  return previews;
}
