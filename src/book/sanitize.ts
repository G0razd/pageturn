import DOMPurify from "dompurify";
import { unwrapLayoutTables } from "./layoutTables.ts";
import { textScale } from "./textScale.ts";

const ALLOWED_URI = /^(?:(?:https?|mailto|tel|blob|data):|#|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;
const ROOT_SELECTOR = /^(?:html|body|:root)(?=$|[\s.#[:>+~])/i;
const ROOT_TOKEN = /^(?:html|body|:root)(?:[.#[:][^\s>+~]*)?/i;
const DROPPED_PROPERTIES =
  /^(?:columns|column-.*|position|top|left|right|bottom|z-index|font-family|line-height)$/i;
const COLOR_PROPERTIES = /^(?:color|background.*|-webkit-text-fill-color)$/i;
const VARIABLE = /var\(\s*(--[^\s,()]+)\s*(?:,([^()]*))?\)/;
const MAX_VARIABLE_DEPTH = 16;
const IMPORTANT_STYLE = /\sstyle="[^"]*!\s*important/i;
const UNSET_COLOR = /^(?:transparent|initial|inherit|unset|revert|revert-layer|rgba\(0, 0, 0, 0\))$/i;
const ROOT_DROPPED_PROPERTIES =
  /^(?:width|height|(?:min|max)-(?:width|height)|margin.*|padding.*|border.*|display|float|overflow.*|transform|font-size|direction)$/i;

const LINK_ATTRIBUTE = /^(?:xlink:)?href$/;
const PICTURE_ELEMENTS = new Set(["image", "feimage"]);
const FILE_PROTOCOLS = new Set(["blob:", "data:"]);

function opensFile(url: string): boolean {
  try {
    return FILE_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

if (DOMPurify.isSupported)
  DOMPurify.addHook("uponSanitizeAttribute", (element, attribute) => {
    if (
      LINK_ATTRIBUTE.test(attribute.attrName) &&
      !PICTURE_ELEMENTS.has(element.nodeName.toLowerCase()) &&
      opensFile(attribute.attrValue)
    )
      attribute.keepAttr = false;
  });

export function sanitizeHtml(html: string): string {
  const clean = DOMPurify.sanitize(unwrapLayoutTables(html), {
    ALLOWED_URI_REGEXP: ALLOWED_URI,
    FORBID_TAGS: [
      "style",
      "link",
      "form",
      "input",
      "button",
      "textarea",
      "select",
      "iframe",
      "frame",
      "object",
      "embed",
      "meta",
      "base",
    ],
    ADD_ATTR: ["target", "epub:type"],
  });
  return IMPORTANT_STYLE.test(clean) ? overridableColors(clean) : clean;
}

export function overridableColors(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const { style } of Array.from(template.content.querySelectorAll<HTMLElement>("[style]")))
    for (const property of Array.from(style))
      if (style.getPropertyPriority(property) && COLOR_PROPERTIES.test(property))
        style.setProperty(property, style.getPropertyValue(property));
  return template.innerHTML;
}

function scopeSelector(selector: string, scope: string): string {
  let rest = selector;
  while (ROOT_SELECTOR.test(rest)) rest = rest.replace(ROOT_TOKEN, "").replace(/^\s*>?\s*/, "");
  return rest ? `${scope} ${rest}` : scope;
}

export function scopeSelectors(list: string, scope: string): { inner: string[]; root: boolean } {
  const scoped = list
    .split(",")
    .map((selector) => selector.trim())
    .filter(Boolean)
    .map((selector) => scopeSelector(selector, scope));
  return { inner: scoped.filter((selector) => selector !== scope), root: scoped.includes(scope) };
}

export function keepsProperty(property: string, root: boolean): boolean {
  return (
    !DROPPED_PROPERTIES.test(property) &&
    !COLOR_PROPERTIES.test(property) &&
    !(root && ROOT_DROPPED_PROPERTIES.test(property))
  );
}

function keptStyle(style: CSSStyleDeclaration, keeps: (property: string) => boolean): string {
  for (const property of Array.from(style)) if (!keeps(property)) style.removeProperty(property);
  return style.cssText;
}

export function blockDirection(scope: string, direction: string): string {
  return `:where(${scope} > :not([dir])) { direction: ${direction} }`;
}

type WriteRule = (rule: CSSStyleRule | CSSFontFaceRule) => string[];

function writeRules(rules: CSSRuleList, write: WriteRule): string {
  const out: string[] = [];
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule || rule instanceof CSSFontFaceRule) {
      out.push(...write(rule));
    } else if (rule instanceof CSSMediaRule) {
      const inner = writeRules(rule.cssRules, write);
      if (inner) out.push(`@media ${rule.conditionText} { ${inner} }`);
    }
  }
  return out.join("\n");
}

const layoutRule =
  (scope: string): WriteRule =>
  (rule) => {
    if (rule instanceof CSSFontFaceRule) return [rule.cssText];
    const { inner, root } = scopeSelectors(rule.selectorText, scope);
    const out: string[] = [];
    const innerStyle = keptStyle(rule.style, (property) => keepsProperty(property, false));
    if (inner.length && innerStyle) out.push(`${inner.join(", ")} { ${innerStyle} }`);
    if (root && rule.style.direction) out.push(blockDirection(scope, rule.style.direction));
    const rootStyle = root && keptStyle(rule.style, (property) => keepsProperty(property, true));
    if (rootStyle) out.push(`${scope} { ${rootStyle} }`);
    return out;
  };

const colorRule =
  (scope: string, page: string, variables: Map<string, string>): WriteRule =>
  (rule) => {
    if (rule instanceof CSSFontFaceRule) return [];
    const { inner, root } = scopeSelectors(rule.selectorText, scope);
    const out: string[] = [];
    const pageStyle = root
      ? pageColors(
          resolveVariables(rule.style.color, variables),
          resolveVariables(rule.style.backgroundColor, variables),
        )
      : "";
    if (pageStyle) out.push(`${page} { ${pageStyle} }`);
    const innerStyle = keptStyle(rule.style, (property) => COLOR_PROPERTIES.test(property));
    if (inner.length && innerStyle) out.push(`${inner.join(", ")} { ${innerStyle} }`);
    return out;
  };

const typeRule =
  (scope: string, property: string): WriteRule =>
  (rule) => {
    if (rule instanceof CSSFontFaceRule) return [];
    const { inner, root } = scopeSelectors(rule.selectorText, scope);
    const selectors = root ? [...inner, scope] : inner;
    const style = keptStyle(rule.style, (name) => name === property);
    return selectors.length && style ? [`${selectors.join(", ")} { ${style} }`] : [];
  };

export function resolveVariables(value: string, variables: Map<string, string>): string {
  let resolved = value;
  for (let depth = 0; depth < MAX_VARIABLE_DEPTH && VARIABLE.test(resolved); depth++)
    resolved = resolved.replace(
      VARIABLE,
      (_, name: string, fallback = "initial") => variables.get(name) ?? fallback,
    );
  return VARIABLE.test(resolved) ? "initial" : resolved.trim();
}

function pageVariables(rules: CSSRuleList): Map<string, string> {
  const variables = new Map<string, string>();
  for (const rule of Array.from(rules)) {
    if (!(rule instanceof CSSStyleRule) || !scopeSelectors(rule.selectorText, "").root) continue;
    for (const property of Array.from(rule.style))
      if (property.startsWith("--")) variables.set(property, rule.style.getPropertyValue(property).trim());
  }
  return variables;
}

export function pageColors(ink: string, paper: string): string {
  const declare = (name: string, value: string, initial: string) =>
    value ? [`${name}: ${UNSET_COLOR.test(value) ? initial : value};`] : [];
  return [...declare("--paper", paper, "#fff"), ...declare("--ink", ink, "#000")].join(" ");
}

function parseCss(css: string): CSSRuleList | null {
  if (!css.trim()) return null;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css.replace(/@import[^;]*;/gi, ""));
    return sheet.cssRules;
  } catch (error) {
    console.warn("Book stylesheet ignored", error);
    return null;
  }
}

function rewriteCss(css: string, writer: (rules: CSSRuleList) => WriteRule): string {
  const rules = parseCss(css);
  return rules ? writeRules(rules, writer(rules)) : "";
}

export const scopeCss = (css: string, scope: string) => rewriteCss(css, () => layoutRule(scope));

export const scopeColors = (css: string, scope: string, page: string) =>
  rewriteCss(css, (rules) => colorRule(scope, page, pageVariables(rules)));

export const scopeFonts = (css: string, scope: string) =>
  rewriteCss(css, () => typeRule(scope, "font-family"));

export const scopeLines = (css: string, scope: string) =>
  rewriteCss(css, () => typeRule(scope, "line-height"));

export type RootElement = "html" | "body";

export function rootElement(selector: string): RootElement | null {
  const last =
    selector
      .trim()
      .split(/[\s>]+/)
      .at(-1) ?? "";
  if (scopeSelector(selector.trim(), "") !== "") return null;
  return /^body/i.test(last) ? "body" : "html";
}

export function bookTextScale(css: string): number {
  const sizes: Record<RootElement, string> = { html: "", body: "" };
  for (const rule of Array.from(parseCss(css) ?? [])) {
    if (!(rule instanceof CSSStyleRule) || !rule.style.fontSize) continue;
    for (const selector of rule.selectorText.split(",")) {
      const root = rootElement(selector);
      if (root) sizes[root] = rule.style.fontSize;
    }
  }
  return textScale(sizes.html, sizes.body);
}
