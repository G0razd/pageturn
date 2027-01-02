export function parseCss(css: string): CSSRuleList | null {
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

export const wellFormedCss = (css: string): string =>
  Array.from(parseCss(css) ?? [], (rule) => rule.cssText).join("\n");
