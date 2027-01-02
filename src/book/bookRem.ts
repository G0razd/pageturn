const REM_OR_TEXT =
  /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|url\([^)]*\)|-?[a-z_][\w-]*|--[\w-]+|([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)rem\b/gi;
const REM_FONT_SIZE = /font(?:-size)?\s*:[^;{}]*\drem\b/i;
const REM_STYLE = /\sstyle="[^"]*\drem\b/i;
const BOOK_REM = /calc\(var\(--pt-font-size, 1rem\) \* (-?[\d.]+)\)/g;

export const sizesTextInRem = (css: string) => REM_FONT_SIZE.test(css);

export const inBookRem = (declarations: string, rem: number): string =>
  declarations.replace(REM_OR_TEXT, (text, size?: string) =>
    size === undefined ? text : `calc(var(--pt-font-size, 1rem) * ${+(Number(size) * rem).toFixed(4)})`,
  );

export function inlineBookRem(html: string, rem: number): string {
  if (!REM_STYLE.test(html)) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const element of Array.from(template.content.querySelectorAll("[style]")))
    element.setAttribute("style", inBookRem(element.getAttribute("style")!, rem));
  return template.innerHTML;
}

export const plainRem = (text: string): string => text.replace(BOOK_REM, "$1rem");
