import { wellFormedCss } from "./parseCss.ts";

const SHEET_START =
  /\s+|\/\*[\s\S]*?\*\/|<!--|-->|@(?:charset|layer)[^;{}]*;|@import\b((?:"[^"]*"|'[^']*'|[^;"'{}])*)(?:;|$)/giy;
const IMPORT = /^\s*(?:url\(\s*)?(?:"([^"]*)"|'([^']*)'|([^\s"')]+))\s*\)?([\s\S]*)$/i;
const LAYER = /^\s*layer(?:\([^)]*\)|(?![\w(-]))/i;
const EVERY_MEDIUM = /^(?:all)?$/i;

type LoadSheet = (url: string) => Promise<string>;

function once(load: LoadSheet): LoadSheet {
  const loaded = new Map<string, Promise<string>>();
  return (url) => {
    const text = loaded.get(url) ?? load(url);
    loaded.set(url, text);
    return text;
  };
}

async function importedCss(statement: string, load: LoadSheet): Promise<string> {
  const [, double, single, bare, rest = ""] = IMPORT.exec(statement) ?? [];
  const url = double ?? single ?? bare;
  if (!url?.startsWith("blob:")) return "";
  const css = await load(url);
  const media = rest.replace(LAYER, "").trim();
  return !css || EVERY_MEDIUM.test(media) ? css : `@media ${media} {\n${css}\n}`;
}

async function withImports(css: string, load: LoadSheet): Promise<string> {
  const start = Array.from(css.matchAll(SHEET_START));
  const imports = start.flatMap(([, statement]) => statement ?? []);
  if (!imports.length) return css;
  const imported = await Promise.all(imports.map((statement) => importedCss(statement, load)));
  const end = start.reduce((length, [text]) => length + text.length, 0);
  return [...imported, css.slice(end)].filter(Boolean).join("\n");
}

export function sheetReader(fetchText: LoadSheet) {
  const read = once(async (url) => withImports(await fetchText(url), load));
  const load = once(async (url) => {
    try {
      return wellFormedCss(await read(url));
    } catch (error) {
      console.warn("Book stylesheet ignored", error);
      return "";
    }
  });
  return { read, expand: (css: string) => withImports(css, load) };
}
