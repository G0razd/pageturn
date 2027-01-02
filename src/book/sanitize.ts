import DOMPurify from "dompurify";
import { inBookRem, sizesTextInRem } from "./bookRem.ts";
import { unwrapLayoutTables } from "./layoutTables.ts";
import { parseCss } from "./parseCss.ts";
import { isOwnAddress, isOwnSrcset, withoutRemoteAddresses } from "./remoteAddresses.ts";
import { ownClass, RootStyles, type BookSheet, type RootReach } from "./rootReach.ts";
import { insideRoot, type RootElement } from "./rootSelectors.ts";
import { textSizes, type TextSizes } from "./textScale.ts";

const ALLOWED_URI = /^(?:(?:https?|mailto|tel|blob|data):|#|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;
const DROPPED_PROPERTIES =
  /^(?:columns|column-.*|position|top|left|right|bottom|z-index|font-family|line-height|(?:-webkit-|-epub-)?writing-mode)$/i;
const COLOR_PROPERTIES = /^(?:color|background.*|-webkit-text-fill-color)$/i;
const VARIABLE = /var\(\s*(--[^\s,()]+)\s*(?:,([^()]*))?\)/;
const MAX_VARIABLE_DEPTH = 16;
const WRITING_MODE = /writing-mode$/i;
const VERTICAL_STYLE = /\sstyle="[^"]*writing-mode/i;
const IMPORTANT_STYLE = /\sstyle="[^"]*!\s*important/i;
const UNSET_COLOR = /^(?:transparent|initial|inherit|unset|revert|revert-layer|rgba\(0, 0, 0, 0\))$/i;
const ROOT_DROPPED_PROPERTIES =
  /^(?:width|height|(?:min|max)-(?:width|height)|margin.*|padding.*|border.*|display|float|overflow.*|transform|font-size|direction)$/i;

const LINK_ATTRIBUTE = /^(?:xlink:)?href$/;
const LINK_ELEMENTS = new Set(["a", "area"]);
const ADDRESS_ATTRIBUTE = /^(?:src|poster|background)$/;
const PAINT = /^(?:fill|stroke|filter|mask|clip-path|marker-(?:start|mid|end))$/;
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const MATHML_NAMESPACE = "http://www.w3.org/1998/Math/MathML";
const FILE_PROTOCOLS = new Set(["blob:", "data:"]);

function opensFile(url: string): boolean {
  try {
    return FILE_PROTOCOLS.has(new URL(url).protocol);
  } catch {
    return false;
  }
}

const isLink = (element: Element) =>
  LINK_ELEMENTS.has(element.nodeName.toLowerCase()) || element.namespaceURI === MATHML_NAMESPACE;

function keepsAddress(element: Element, name: string, value: string): boolean {
  if (LINK_ATTRIBUTE.test(name)) return isLink(element) ? !opensFile(value) : isOwnAddress(value);
  if (name === "srcset") return isOwnSrcset(value);
  return !ADDRESS_ATTRIBUTE.test(name) || isOwnAddress(value);
}

if (DOMPurify.isSupported)
  DOMPurify.addHook("uponSanitizeAttribute", (element, attribute) => {
    const { attrName, attrValue } = attribute;
    if (!keepsAddress(element, attrName, attrValue)) attribute.keepAttr = false;
    else if (attrName === "style" || (element.namespaceURI === SVG_NAMESPACE && PAINT.test(attrName)))
      attribute.attrValue = withoutRemoteAddresses(attrValue);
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
  const horizontal = VERTICAL_STYLE.test(clean) ? horizontalText(clean) : clean;
  return IMPORTANT_STYLE.test(horizontal) ? overridableColors(horizontal) : horizontal;
}

function horizontalText(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const { style } of Array.from(template.content.querySelectorAll<HTMLElement>("[style]")))
    for (const property of Array.from(style)) if (WRITING_MODE.test(property)) style.removeProperty(property);
  return template.innerHTML;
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
  const rest = insideRoot(selector);
  return rest ? `${scope} ${rest}` : scope;
}

const selectorsOf = (list: string) =>
  list
    .split(",")
    .map((selector) => selector.trim())
    .filter(Boolean);

export function scopeSelectors(list: string, scope: string): { inner: string[]; root: boolean } {
  const scoped = selectorsOf(list).map((selector) => scopeSelector(selector, scope));
  return { inner: scoped.filter((selector) => selector !== scope), root: scoped.includes(scope) };
}

export function keepsProperty(property: string, root: boolean): boolean {
  return (
    !DROPPED_PROPERTIES.test(property) &&
    !COLOR_PROPERTIES.test(property) &&
    !(root && ROOT_DROPPED_PROPERTIES.test(property))
  );
}

type KeptStyle = (style: CSSStyleDeclaration, keeps: (property: string) => boolean) => string;

const styleKeeper =
  (rem: number): KeptStyle =>
  (style, keeps) => {
    for (const property of Array.from(style)) if (!keeps(property)) style.removeProperty(property);
    return inBookRem(style.cssText, rem);
  };

export function blockDirection(scope: string, direction: string): string {
  return `:where(${scope} > :not([dir])) { direction: ${direction} }`;
}

interface RuleScope {
  inner: string[];
  whole: boolean;
  own: string[];
}

type ScopeRule = (selectorText: string) => RuleScope;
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
  (scope: string, scopeRule: ScopeRule, keptStyle: KeptStyle): WriteRule =>
  (rule) => {
    if (rule instanceof CSSFontFaceRule) return [rule.cssText];
    const { inner, whole, own } = scopeRule(rule.selectorText);
    const { direction } = rule.style;
    const out: string[] = [];
    const innerStyle = keptStyle(rule.style, (property) => keepsProperty(property, false));
    if (inner.length && innerStyle) out.push(`${inner.join(", ")} { ${innerStyle} }`);
    if (whole && direction) out.push(blockDirection(scope, direction));
    const rootStyle = keptStyle(rule.style, (property) => keepsProperty(property, true));
    if (whole && rootStyle) out.push(`${scope} { ${rootStyle} }`);
    const ownStyle = [rootStyle, direction && `direction: ${direction};`].filter(Boolean).join(" ");
    if (own.length && ownStyle) out.push(`${own.join(", ")} { ${ownStyle} }`);
    return out;
  };

const colorRule =
  (page: string, scopeRule: ScopeRule, keptStyle: KeptStyle, variables: Map<string, string>): WriteRule =>
  (rule) => {
    if (rule instanceof CSSFontFaceRule) return [];
    const { inner, whole, own } = scopeRule(rule.selectorText);
    const out: string[] = [];
    const pageStyle = whole
      ? pageColors(
          resolveVariables(rule.style.getPropertyValue("color"), variables),
          resolveVariables(rule.style.getPropertyValue("background-color"), variables),
        )
      : "";
    if (pageStyle) out.push(`${page} { ${pageStyle} }`);
    const selectors = [...inner, ...own];
    const style = keptStyle(rule.style, (property) => COLOR_PROPERTIES.test(property));
    if (selectors.length && style) out.push(`${selectors.join(", ")} { ${style} }`);
    return out;
  };

const typeRule =
  (scope: string, scopeRule: ScopeRule, keptStyle: KeptStyle, property: string): WriteRule =>
  (rule) => {
    if (rule instanceof CSSFontFaceRule) return [];
    const { inner, whole, own } = scopeRule(rule.selectorText);
    const selectors = [...inner, ...(whole ? [scope] : []), ...own];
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

function pageVariables(rules: CSSRuleList | null, scopeRule: ScopeRule): [string, string][] {
  return Array.from(rules ?? []).flatMap((rule) =>
    rule instanceof CSSStyleRule && scopeRule(rule.selectorText).whole
      ? Array.from(rule.style)
          .filter((property) => property.startsWith("--"))
          .map((property): [string, string] => [property, rule.style.getPropertyValue(property).trim()])
      : [],
  );
}

export function pageColors(ink: string, paper: string): string {
  const declare = (name: string, value: string, initial: string) =>
    value ? [`${name}: ${UNSET_COLOR.test(value) ? initial : value};`] : [];
  return [...declare("--paper", paper, "#fff"), ...declare("--ink", ink, "#000")].join(" ");
}

const ruleScoper =
  (scope: string, reach: (selectors: string[]) => RootReach): ScopeRule =>
  (selectorText) => {
    const { whole, units } = reach(selectorsOf(selectorText));
    const own = units.map((unit) => `${scope} .${ownClass(unit)}`);
    return { inner: scopeSelectors(selectorText, scope).inner, whole, own };
  };

function bookTextSizes(sheets: BookSheet[], docs: Document[], roots: RootStyles): TextSizes {
  const sizes: Record<RootElement, string> = { html: "", body: "" };
  for (const { css, units } of sheets)
    for (const rule of Array.from(parseCss(css) ?? [])) {
      if (!(rule instanceof CSSStyleRule) || !rule.style.getPropertyValue("font-size")) continue;
      for (const selector of selectorsOf(rule.selectorText)) {
        if (!roots.reach([selector], units).whole) continue;
        const root = roots.matchesOf(selector).find((match) => match !== null);
        if (root) sizes[root] = rule.style.getPropertyValue("font-size");
      }
    }
  const inlineStyles = docs.flatMap((doc) =>
    Array.from(doc.querySelectorAll("[style]"), (element) => element.getAttribute("style")!),
  );
  const textInRem = [...sheets.map(({ css }) => css), ...inlineStyles].some(sizesTextInRem);
  return textSizes(sizes.html, sizes.body, textInRem);
}

export function scopeBookStyles(sheets: BookSheet[], docs: Document[], scope: string, page: string) {
  const roots = new RootStyles(docs);
  const { textScale, rem } = bookTextSizes(sheets, docs, roots);
  const keptStyle = styleKeeper(rem);
  const scoped = sheets.map(({ css, units }) => ({
    css,
    scopeRule: ruleScoper(scope, (selectors) => roots.reach(selectors, units)),
  }));
  const rewrite = (writer: (scopeRule: ScopeRule) => WriteRule) =>
    withoutRemoteAddresses(
      scoped
        .map(({ css, scopeRule }) => {
          const rules = parseCss(css);
          return rules ? writeRules(rules, writer(scopeRule)) : "";
        })
        .filter(Boolean)
        .join("\n"),
    );
  const variables = new Map(scoped.flatMap(({ css, scopeRule }) => pageVariables(parseCss(css), scopeRule)));
  return {
    css: rewrite((scopeRule) => layoutRule(scope, scopeRule, keptStyle)),
    colorCss: rewrite((scopeRule) => colorRule(page, scopeRule, keptStyle, variables)),
    fontCss: rewrite((scopeRule) => typeRule(scope, scopeRule, keptStyle, "font-family")),
    lineCss: rewrite((scopeRule) => typeRule(scope, scopeRule, keptStyle, "line-height")),
    textScale,
    rem,
  };
}

export { rootElement } from "./rootSelectors.ts";
