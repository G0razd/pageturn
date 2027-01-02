const SCOPE_CLASS = /\.book-content(?![\w-])/g;
const PAGE_DIRECTION = /:where\(\.book-content > :not\(\[dir\]\)\)/g;
const DEAD_FONT_FACE = /@font-face\s*\{[^{}]*url\(\s*["']?blob:[^{}]*\}/gi;
const BLOB_ADDRESS = /url\(\s*(["']?)(blob:[^"')\s]*)\1\s*\)/gi;

export const blobAddresses = (css: string) => Array.from(css.matchAll(BLOB_ADDRESS), ([, , url]) => url!);

export const replaceBlobAddresses = (css: string, resolve: (url: string) => string | null) =>
  css.replace(BLOB_ADDRESS, (_, _quote, url: string) => {
    const address = resolve(url);
    return address === null ? "none" : `url("${address}")`;
  });

export const withoutDeadAddresses = (css: string) =>
  replaceBlobAddresses(css.replace(DEAD_FONT_FACE, ""), () => null);

export const bodyCss = (css: string) => css.replace(PAGE_DIRECTION, "body").replace(SCOPE_CLASS, "body");
