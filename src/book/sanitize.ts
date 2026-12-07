import DOMPurify from "dompurify";

const ALLOWED_URI = /^(?:(?:https?|mailto|tel|blob|data):|#|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i;
const ROOT_SELECTOR = /^(?:html|body|:root)(?=$|[\s.#[:>+~])/i;
const ROOT_TOKEN = /^(?:html|body|:root)(?:[.#[:][^\s>+~]*)?/i;
const DROPPED_PROPERTIES =
  /^(?:columns|column-.*|position|top|left|right|bottom|z-index|color|background.*|font-family|line-height)$/i;
const ROOT_DROPPED_PROPERTIES = /^(?:width|height|min-height|max-width|margin.*|padding.*|background.*)$/i;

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

export function scopeSelector(selector: string, scope: string): string {
  return selector
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      let rest = part;
      while (ROOT_SELECTOR.test(rest)) rest = rest.replace(ROOT_TOKEN, "").replace(/^\s*>?\s*/, "");
      return rest ? `${scope} ${rest}` : scope;
    })
    .join(", ");
}

function scopeRules(rules: CSSRuleList, scope: string): string {
  const out: string[] = [];
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule) {
      const root = ROOT_SELECTOR.test(rule.selectorText.trim());
      const style = rule.style;
      for (const property of Array.from(style)) {
        if (DROPPED_PROPERTIES.test(property) || (root && ROOT_DROPPED_PROPERTIES.test(property)))
          style.removeProperty(property);
      }
      if (root) style.removeProperty("font-size");
      if (style.length === 0) continue;
      out.push(`${scopeSelector(rule.selectorText, scope)} { ${style.cssText} }`);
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
