export interface TextRule {
  find: string;
  replace: string;
  regex: boolean;
  caseSensitive: boolean;
}

type RuleScope = "book" | "all";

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

function compileRule(rule: TextRule): CompiledRule {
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

function htmlTemplate(html: string): HTMLTemplateElement {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template;
}

export function textPieces(html: string): string[] {
  return textNodes(htmlTemplate(html).content).map((node) => node.data);
}

export function applyRulesToHtml(
  html: string,
  compiled: readonly NonNullable<CompiledRule>[],
): { html: string; text: string } {
  const template = htmlTemplate(html);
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

const piecesOf = (text: string | readonly string[]) => (typeof text === "string" ? [text] : text);

export function countMatches(text: string | readonly string[], rule: TextRule): number {
  const compiled = compileRule(rule);
  if (!compiled) return 0;
  let count = 0;
  for (const piece of piecesOf(text))
    for (const match of piece.matchAll(compiled.pattern)) if (match[0] !== "") count++;
  return count;
}

function previewOf(
  pieces: readonly string[],
  start: number,
  end: number,
  compiled: readonly NonNullable<CompiledRule>[],
): RulePreview {
  const preview = { before: "", after: "" };
  let offset = 0;
  for (const piece of pieces) {
    const shown = piece.slice(Math.max(0, start - offset), Math.max(0, end - offset));
    offset += piece.length;
    if (!shown) continue;
    preview.before += shown;
    preview.after += applyCompiledRules(shown, compiled);
  }
  return preview;
}

export function previewMatches(
  text: string | readonly string[],
  rules: readonly TextRule[],
  limit: number,
): RulePreview[] {
  const pieces = piecesOf(text);
  const compiled = compileRules(rules);
  const previews: RulePreview[] = [];
  for (const rule of compiled) {
    let offset = 0;
    for (const piece of pieces) {
      for (const match of piece.matchAll(rule.pattern)) {
        if (previews.length >= limit) return previews;
        if (match[0] === "") continue;
        const start = offset + match.index;
        const end = start + match[0].length;
        previews.push(
          previewOf(pieces, Math.max(0, start - PREVIEW_CONTEXT), end + PREVIEW_CONTEXT, compiled),
        );
      }
      offset += piece.length;
    }
  }
  return previews;
}
