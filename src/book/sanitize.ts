import DOMPurify from "dompurify";

const ALLOWED_URI = /^(?:(?:https?|mailto|tel|blob|data):|#|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;
const ROOT_SELECTOR = /^(?:html|body|:root)(?=$|[\s.#[:>+~])/i;
const ROOT_TOKEN = /^(?:html|body|:root)(?:[.#[:][^\s>+~]*)?/i;
const DROPPED_PROPERTIES =
  /^(?:columns|column-.*|position|top|left|right|bottom|z-index|color|background.*|font-family|line-height)$/i;
const ROOT_DROPPED_PROPERTIES =
  /^(?:width|height|(?:min|max)-(?:width|height)|margin.*|padding.*|border.*|display|float|overflow.*|transform|font-size|direction)$/i;

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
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
  return !DROPPED_PROPERTIES.test(property) && !(root && ROOT_DROPPED_PROPERTIES.test(property));
}

function keptStyle(style: CSSStyleDeclaration, root: boolean): string {
  for (const property of Array.from(style))
    if (!keepsProperty(property, root)) style.removeProperty(property);
  return style.cssText;
}

export function blockDirection(scope: string, direction: string): string {
  return `:where(${scope} > :not([dir])) { direction: ${direction} }`;
}

function scopeRules(rules: CSSRuleList, scope: string): string {
  const out: string[] = [];
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule) {
      const { inner, root } = scopeSelectors(rule.selectorText, scope);
      const innerStyle = keptStyle(rule.style, false);
      if (inner.length && innerStyle) out.push(`${inner.join(", ")} { ${innerStyle} }`);
      if (root && rule.style.direction) out.push(blockDirection(scope, rule.style.direction));
      const rootStyle = root && keptStyle(rule.style, true);
      if (rootStyle) out.push(`${scope} { ${rootStyle} }`);
    } else if (rule instanceof CSSMediaRule) {
      const inner = scopeRules(rule.cssRules, scope);
      if (inner) out.push(`@media ${rule.conditionText} { ${inner} }`);
    } else if (rule instanceof CSSFontFaceRule) {
      out.push(rule.cssText);
    }
  }
  return out.join("\n");
}

export function scopeCss(css: string, scope: string): string {
  if (!css.trim()) return "";
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css.replace(/@import[^;]*;/gi, ""));
    return scopeRules(sheet.cssRules, scope);
  } catch (error) {
    console.warn("Book stylesheet ignored", error);
    return "";
  }
}
