import { declaredCharset, markedCharset } from "./charset.ts";

const XLINK = "http://www.w3.org/1999/xlink";
const FB2_ELEMENTS = new Set(
  (
    "FictionBook stylesheet description title-info src-title-info document-info publish-info custom-info " +
    "output part output-document-class genre author first-name middle-name last-name nickname home-page email " +
    "id book-title annotation keywords date coverpage lang src-lang translator sequence program-used src-url " +
    "src-ocr version history publisher book-name city year isbn body section title epigraph image p poem " +
    "subtitle cite empty-line table text-author stanza v tr th td strong emphasis style a strikethrough sub " +
    "sup code binary"
  ).split(" "),
);
const XML_DECLARATION = /^\s*<\?xml\s[^>]*\?>/i;
const ATTRIBUTES = String.raw`(?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*`;
const MARKUP = new RegExp(
  [
    String.raw`<!--[\s\S]*?-->`,
    String.raw`<!DOCTYPE[^>[]*(?:\[[\s\S]*?\]\s*)?>`,
    String.raw`<\?[\s\S]*?\?>`,
    String.raw`<!\[CDATA\[(?<cdata>[\s\S]*?)\]\]>`,
    String.raw`(?<tag></?(?<name>[A-Za-z][\w-]*)${ATTRIBUTES}\s*/?>)`,
    String.raw`(?<text><|\]\]>|&(?:#\d+;|#x[\da-f]+;|[a-z][a-z\d]*;)?)`,
  ].join("|"),
  "gi",
);
const REFERENCE = /&(?:#\d+;|#x[\da-f]+;|[a-z][a-z\d]*;)?/gi;
const XML_ENTITY = /^&(?:amp|lt|gt|quot|apos);$/;
const UNSAFE_CHARACTER = /[\p{Cc}\p{Cn}]/gu;
const ROOT_TAG = /<FictionBook(?=[\s>])/;
const ATTRIBUTE_PREFIX = /\s([A-Za-z_][\w.-]*):[\w.-]+\s*=\s*["']/g;

const isXmlCharacter = (code: number) =>
  code === 0x9 ||
  code === 0xa ||
  code === 0xd ||
  (code >= 0x20 && code <= 0xd7ff) ||
  (code >= 0xe000 && code <= 0xfffd) ||
  (code >= 0x10000 && code <= 0x10ffff);

const escapeText = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function htmlEntity(reference: string): string {
  const text = new DOMParser().parseFromString(reference, "text/html").body.textContent ?? "";
  return escapeText(text.endsWith(";") ? reference : text);
}

function repairReference(reference: string): string {
  if (XML_ENTITY.test(reference)) return reference;
  if (reference.startsWith("&#")) {
    const digits = reference.slice(2, -1);
    const code = /^x/i.test(digits) ? parseInt(digits.slice(1), 16) : parseInt(digits, 10);
    return isXmlCharacter(code) ? `&#${code};` : "";
  }
  return reference === "&" ? "&amp;" : htmlEntity(reference);
}

const repairTag = (tag: string) =>
  `<${tag.slice(1).replaceAll("<", "&lt;").replace(REFERENCE, repairReference)}`;

function declarePrefixes(xml: string, tags: readonly string[]): string {
  const used = new Set(
    tags.flatMap((tag) => Array.from(tag.matchAll(ATTRIBUTE_PREFIX), ([, prefix]) => prefix!)),
  );
  const missing = [...used].filter(
    (prefix) => !/^xml/i.test(prefix) && !tags.some((tag) => tag.includes(`xmlns:${prefix}`)),
  );
  return xml.replace(ROOT_TAG, (root) =>
    [root, ...missing.map((prefix) => `xmlns:${prefix}="${XLINK}"`)].join(" "),
  );
}

function repairFb2(xml: string): string {
  const prefixedTags: string[] = [];
  const repaired = xml
    .replace(UNSAFE_CHARACTER, (character) => (isXmlCharacter(character.codePointAt(0)!) ? character : ""))
    .replace(MARKUP, (...match) => {
      const { cdata, tag, name, text } = match.at(-1) as Record<string, string | undefined>;
      if (cdata) return escapeText(cdata);
      if (tag && FB2_ELEMENTS.has(name!)) {
        const whole = repairTag(tag);
        if (whole.includes(":")) prefixedTags.push(whole);
        return whole;
      }
      if (tag) return escapeText(tag);
      if (!text) return "";
      return text.startsWith("&") ? repairReference(text) : escapeText(text);
    });
  return declarePrefixes(repaired, prefixedTags);
}

export function decodeFb2(bytes: Uint8Array): string {
  const charset = markedCharset(bytes) ?? declaredCharset(bytes) ?? "utf-8";
  return new TextDecoder(charset).decode(bytes).replace(XML_DECLARATION, "");
}

const parseXml = (xml: string) => new DOMParser().parseFromString(xml, "application/xml");

const parserError = (doc: Document) => doc.getElementsByTagName("parsererror")[0];

export function parseFb2(xml: string): { xml: string; doc: Document } {
  const doc = parseXml(xml);
  if (!parserError(doc)) return { xml, doc };
  const repaired = repairFb2(xml);
  const repairedDoc = parseXml(repaired);
  const error = parserError(repairedDoc);
  if (error) throw new Error(`The FB2 file is not valid XML: ${error.textContent}`);
  return { xml: repaired, doc: repairedDoc };
}
