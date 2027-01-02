const OWN_ADDRESS = /^\s*(?:blob:|data:|#|$)/i;
const EMPTY_ADDRESS = '"data:,"';
const SRCSET_SIZE = /^[\d.]+[wxh]$/;

const ESCAPE = /\\(?:([\da-f]{1,6})\s?|([\s\S]))/gi;
const NAME_LETTER = /^[a-z-]$/i;
const LARGEST_CODE_POINT = 0x10ffff;

const TOKEN =
  /\/\*[\s\S]*?(?:\*\/|$)|("(?:[^"\\\n]|\\[\s\S])*"?|'(?:[^'\\\n]|\\[\s\S])*'?)|url\(\s*("(?:[^"\\\n]|\\[\s\S])*"?|'(?:[^'\\\n]|\\[\s\S])*'?|(?:[^)\\]|\\[\s\S])*)[^)]*\)?|([\w-]*)\(|\)|(--[\w-]+)/gi;
const TAKES_ADDRESS_AS_TEXT = /^(?:(?:-webkit-)?image-set|image|src)$/i;
const MISSING_VARIABLE = "--pt-no-address";

const characterOf = (hex: string) => {
  const code = Number.parseInt(hex, 16);
  return code > 0 && code <= LARGEST_CODE_POINT ? String.fromCodePoint(code) : "";
};

const unescaped = (css: string) =>
  css.replace(ESCAPE, (_, hex?: string, character = "") => (hex ? characterOf(hex) : character));

const withPlainNames = (css: string) =>
  css.replace(/\r\n?|\f/g, "\n").replace(ESCAPE, (escape, hex?: string, character = "") => {
    const plain = hex ? characterOf(hex) : character;
    if (NAME_LETTER.test(plain)) return plain;
    return hex ? `\\${hex} ` : escape;
  });

export const isOwnAddress = (address: string) => OWN_ADDRESS.test(address);

const isOwnText = (text: string) => isOwnAddress(unescaped(text).replace(/^["']|["']$/g, ""));

export const isOwnSrcset = (srcset: string) =>
  srcset
    .split(/\s+/)
    .map((part) => part.replace(/^,+|,+$/g, ""))
    .every((part) => isOwnAddress(part) || SRCSET_SIZE.test(part));

export function withoutRemoteAddresses(css: string): string {
  const open: string[] = [];
  const takesText = () =>
    open.some((name) => TAKES_ADDRESS_AS_TEXT.test(name)) && open.at(-1)?.toLowerCase() !== "type";
  return withPlainNames(css).replace(
    TOKEN,
    (token, text?: string, address?: string, name?: string, variable?: string) => {
      if (text !== undefined) return !takesText() || isOwnText(text) ? token : EMPTY_ADDRESS;
      if (address !== undefined) return isOwnText(address) ? token : `url(${EMPTY_ADDRESS})`;
      if (variable !== undefined) return takesText() ? MISSING_VARIABLE : token;
      if (name !== undefined) open.push(name);
      else if (token === ")") open.pop();
      return token;
    },
  );
}
