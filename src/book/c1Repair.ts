import type { ReflowBook, TocItem } from "./types.ts";

const C1_FIRST = 0x80;
const C1_LAST = 0x9f;
const C1 = new RegExp(`[${String.fromCharCode(C1_FIRST)}-${String.fromCharCode(C1_LAST)}]`, "g");
const CENTRAL_EUROPEAN = /^(?:cs|sk|pl|hu|hr|sl|bs|ro|sq|sr-latn)\b/i;
const ONLY_IN_1250 = [0x8d, 0x8f, 0x9d].map((code) => String.fromCharCode(code));

export type C1Codepage = "windows-1250" | "windows-1252";

export function hasC1(text: string): boolean {
  C1.lastIndex = 0;
  return C1.test(text);
}

export function isCentralEuropean(language?: string): boolean {
  return !!language && CENTRAL_EUROPEAN.test(language);
}

export function pickCodepage(text: string, language?: string): C1Codepage {
  if (isCentralEuropean(language)) return "windows-1250";
  return ONLY_IN_1250.some((char) => text.includes(char)) ? "windows-1250" : "windows-1252";
}

export function repairC1(text: string, codepage: C1Codepage): string {
  const decoder = new TextDecoder(codepage);
  return text.replace(C1, (char) => decoder.decode(new Uint8Array([char.charCodeAt(0)])));
}

export function mapBookText(book: ReflowBook, fix: (text: string) => string): ReflowBook {
  const fixToc = (items: TocItem[]): TocItem[] =>
    items.map((item) => ({ ...item, label: fix(item.label), children: fixToc(item.children) }));
  return {
    ...book,
    title: fix(book.title),
    author: fix(book.author),
    chapters: book.chapters.map((chapter) => ({
      ...chapter,
      html: fix(chapter.html),
      text: fix(chapter.text),
      title: fix(chapter.title),
    })),
    toc: fixToc(book.toc),
  };
}

export function repairC1Book(book: ReflowBook): ReflowBook {
  const sample = book.chapters.map((chapter) => chapter.text).join("");
  if (!hasC1(sample) && !hasC1(book.title) && !hasC1(book.author)) return book;
  const codepage = pickCodepage(sample, book.language);
  return mapBookText(book, (text) => (hasC1(text) ? repairC1(text, codepage) : text));
}
