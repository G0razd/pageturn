const SCOPE_CLASS = /\.book-content(?![\w-])/g;
const PAGE_DIRECTION = /:where\(\.book-content > :not\(\[dir\]\)\)/g;
const DEAD_FONT_FACE = /@font-face\s*\{[^{}]*url\(\s*["']?blob:[^{}]*\}/gi;
const DEAD_ADDRESS = /url\(\s*(?:"blob:[^"]*"|'blob:[^']*'|blob:[^)]*)\s*\)/gi;

export const withoutDeadAddresses = (css: string) =>
  css.replace(DEAD_FONT_FACE, "").replace(DEAD_ADDRESS, "none");

export const bodyCss = (css: string) => css.replace(PAGE_DIRECTION, "body").replace(SCOPE_CLASS, "body");
