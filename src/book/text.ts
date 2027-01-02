import { declaredCharset, decodeDamagedUtf8, decodeDeclared, markedCharset } from "./charset.ts";
import { withoutPageHeads } from "./pageHeads.ts";
import { printedPageNumbers, withoutPageNumber } from "./pageNumbers.ts";
import { separateParagraphs, SHORT_LINE } from "./paragraphs.ts";

export interface TextSection {
  title: string | null;
  blocks: string[];
}

const CHUNK_SIZE = 50_000;
const MAX_HEADING = 80;
const ROMAN = /^(?=[IVXLCDM])M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})\.?$/;
const MARKDOWN_HEADING = /^#{1,6}\s+(.+?)\s*#*$/;
const CHAPTER_HEADING = /^(?:chapter|kapitola)(?:\s+(?:\d+|[ivxlcdm]+)\b.*)?$/i;
const NON_UTF8_FALLBACKS = ["windows-1250", "windows-1252"] as const;
const CZECH_LETTERS = /[ěščřžůťďň]/gi;
const WESTERN_LETTERS = /[àâçèêëîïôûüœ]/gi;

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]!);

export const naturalCompare = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

const countMatches = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

const looksCzech = (czech: string, western: string) =>
  countMatches(czech, CZECH_LETTERS) > countMatches(western, WESTERN_LETTERS);

function decodeLegacy(bytes: Uint8Array): string {
  const [czech, western] = NON_UTF8_FALLBACKS.map((label) => new TextDecoder(label).decode(bytes));
  return looksCzech(czech!, western!) ? czech! : western!;
}

const strayCharset = (readable: string) => (looksCzech(readable, readable) ? "windows-1250" : "windows-1252");

export function decodeText(bytes: Uint8Array, declared: string | null = null): string {
  const marked = markedCharset(bytes);
  if (marked?.startsWith("utf-16")) return new TextDecoder(marked).decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return (
      decodeDamagedUtf8(bytes, strayCharset) ??
      (declared && decodeDeclared(bytes, declared)) ??
      decodeLegacy(bytes)
    );
  }
}

export const decodeHtml = (bytes: Uint8Array) => decodeText(bytes, declaredCharset(bytes));

export function headingOf(line: string): string | null {
  const text = line.trim();
  if (!text) return null;
  const markdown = MARKDOWN_HEADING.exec(text);
  if (markdown) return markdown[1]!;
  if (text.length > MAX_HEADING) return null;
  return CHAPTER_HEADING.test(text) || ROMAN.test(text) ? text : null;
}

const blocksOf = (lines: string[]) =>
  lines
    .join("\n")
    .split(/\n[^\S\n]*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

function splitOversized(block: string, limit: number): string[] {
  if (block.length <= limit) return [block];
  const parts: string[] = [];
  let current = "";
  const push = () => {
    if (current) parts.push(current);
    current = "";
  };
  for (const line of block.split("\n")) {
    for (let start = 0; start < line.length || start === 0; start += limit) {
      const piece = line.slice(start, start + limit);
      if (current && current.length + piece.length + 1 > limit) push();
      current = current ? `${current}\n${piece}` : piece;
    }
  }
  push();
  return parts;
}

function chunk(blocks: string[], limit: number): TextSection[] {
  const sections: TextSection[] = [];
  let current: string[] = [];
  let size = 0;
  for (const block of blocks.flatMap((entry) => splitOversized(entry, limit))) {
    if (current.length && size + block.length > limit) {
      sections.push({ title: null, blocks: current });
      current = [];
      size = 0;
    }
    current.push(block);
    size += block.length;
  }
  if (current.length) sections.push({ title: null, blocks: current });
  return sections;
}

export function splitText(text: string, limit = CHUNK_SIZE): TextSection[] {
  const lines = separateParagraphs(text.replace(/\r\n?/g, "\n").split("\n"));
  const grouped: { title: string | null; lines: string[] }[] = [{ title: null, lines: [] }];
  for (const line of lines) {
    const title = headingOf(line);
    if (title) grouped.push({ title, lines: [] });
    else grouped[grouped.length - 1]!.lines.push(line);
  }
  if (grouped.length === 1) return chunk(blocksOf(lines), limit);
  return grouped
    .map(({ title, lines: body }) => ({ title, blocks: blocksOf(body) }))
    .filter((section) => section.title !== null || section.blocks.length > 0);
}

function blockHtml(block: string): string {
  const lines = block
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const poetry = lines.length > 1 && lines.every((line) => line.length <= SHORT_LINE);
  return `<p>${escapeHtml(lines.join(poetry ? "\n" : " ")).replace(/\n/g, "<br>")}</p>`;
}

export function sectionHtml(section: TextSection): string {
  const heading = section.title ? `<h2>${escapeHtml(section.title)}</h2>` : "";
  return heading + section.blocks.map(blockHtml).join("");
}

const CHAPTER_NUMBER = /^\d{1,3}\.?$/;
export const DIALOGUE_START = /^(?:[“„"–—»]|>>|,,|-\s)/;
export const SENTENCE_END = /[.!?…:”“"«<]$/;
const SHORT_LINE_RATIO = 0.6;
const LONGEST_PAGE = 10_000;

const linesOf = (text: string) =>
  text.trim()
    ? text
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map((line) => line.trim())
    : [];

export const trimmedLines = (text: string) => linesOf(text.trim());

export const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

export interface PageLine {
  text: string;
  page: number;
}

export interface PageParagraph {
  text: string;
  page: number;
  pageStarts: { page: number; offset: number }[];
}

export interface JoinRules {
  wordBreak: RegExp;
  chapterNumber(text: string): string;
  startsHeading(line: PageLine, previous: PageLine | null, typical: number): boolean;
  startsParagraph(line: PageLine, previous: PageLine, typical: number): boolean;
}

export const isShortLine = (text: string, typical: number) => text.length < typical * SHORT_LINE_RATIO;

export const startsLowercase = (text: string) => /^\p{Ll}/u.test(text);

interface DraftParagraph extends Omit<PageParagraph, "text"> {
  pieces: string[];
  length: number;
  lastPage: number;
}

function appendLine(paragraph: DraftParagraph, { text, page }: PageLine, joint: "word" | "space") {
  const { pieces, pageStarts } = paragraph;
  if (joint === "word") pieces[pieces.length - 1] = pieces[pieces.length - 1]!.slice(0, -1);
  else if (pieces.length) pieces.push(" ");
  if (pieces.length) paragraph.length += joint === "word" ? -1 : 1;
  if (page !== paragraph.lastPage) pageStarts.push({ page, offset: paragraph.length });
  paragraph.lastPage = page;
  pieces.push(text);
  paragraph.length += text.length;
}

const typicalLength = (lines: PageLine[]) =>
  median(lines.filter(({ text }) => text).map(({ text }) => text.length));

export function joinLines(lines: PageLine[], rules: JoinRules): PageParagraph[] {
  const typical = typicalLength(lines);
  const drafts: DraftParagraph[] = [];
  let current: DraftParagraph | null = null;
  let previous: PageLine | null = null;
  let lastPage = -1;
  const open = (line: PageLine) => {
    const draft: DraftParagraph = { pieces: [], length: 0, page: line.page, pageStarts: [], lastPage };
    appendLine(draft, line, "space");
    drafts.push(draft);
    return draft;
  };
  const close = () => {
    current = null;
    previous = null;
  };
  lines.forEach((line, index) => {
    const { text } = line;
    if (!text) return close();
    const isolated = !lines[index - 1]?.text && !lines[index + 1]?.text;
    if (isolated && CHAPTER_NUMBER.test(text)) {
      open({ ...line, text: rules.chapterNumber(text) });
      close();
    } else if (rules.startsHeading(line, previous, typical)) {
      open(line);
      close();
    } else {
      if (!current || !previous || rules.startsParagraph(line, previous, typical)) current = open(line);
      else
        appendLine(
          current,
          line,
          rules.wordBreak.test(previous.text) && startsLowercase(text) ? "word" : "space",
        );
      previous = line;
    }
    lastPage = line.page;
  });
  return drafts.map(({ pieces, page, pageStarts }) => ({ text: pieces.join(""), page, pageStarts }));
}

const OCR_RULES: JoinRules = {
  wordBreak: /-$/,
  chapterNumber: (text) => `# ${text.replace(/\.$/, "")}`,
  startsHeading: ({ text }) => headingOf(text) !== null,
  startsParagraph: ({ text }, previous, typical) =>
    (isShortLine(previous.text, typical) && SENTENCE_END.test(previous.text)) || DIALOGUE_START.test(text),
};

const markHeading = (line: string) => (headingOf(line) ? `# ${line}` : line);

function dropPrinted(pages: string[][]): string[][] | null {
  const printed = printedPageNumbers(pages.map((lines) => trimmedLines(lines.join("\n")).map(markHeading)));
  return printed.some(Boolean) ? pages.map((lines, page) => withoutPageNumber(lines, printed[page]!)) : null;
}

const halvesOf = (lines: string[]) => {
  const middle = Math.ceil(lines.length / 2);
  return [lines.slice(0, middle), lines.slice(middle)];
};

function withoutPrintedEdges(texts: string[]): string[][] {
  const whole = texts.map(linesOf);
  if (median(texts.map(({ length }) => length)) > LONGEST_PAGE) return whole;
  const pages = withoutPageHeads(whole, (line) => headingOf(line) !== null);
  const single = dropPrinted(pages);
  if (single) return single;
  const spreads = dropPrinted(pages.flatMap(halvesOf));
  return spreads ? pages.map((_, page) => spreads.slice(page * 2, page * 2 + 2).flat()) : pages;
}

const QUOTED_SENTENCE_END = /[.!?…][’')\]]+$/;

const isCapitals = (text: string) => /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text);

const endsPage = (text: string) => SENTENCE_END.test(text) || QUOTED_SENTENCE_END.test(text);

function runsOverPage(lines: PageLine[], at: number, next: number, typical: number): boolean {
  const before = lines[at]!;
  const after = lines[next]!;
  if (before.page === after.page) return false;
  const isLabel = (text: string, neighbour?: PageLine) =>
    isCapitals(text) || (!neighbour?.text && isShortLine(text, typical));
  if (isLabel(before.text, lines[at - 1])) return false;
  if (startsLowercase(after.text)) return true;
  return (
    !endsPage(before.text) && !isShortLine(before.text, typical) && !isLabel(after.text, lines[next + 1])
  );
}

function withoutPageEdges(lines: PageLine[]): PageLine[] {
  const typical = typicalLength(lines);
  const shown = lines.flatMap(({ text }, index) => (text ? [index] : []));
  return shown.flatMap((at, position) => {
    const next = shown[position + 1];
    return next !== undefined && runsOverPage(lines, at, next, typical)
      ? [lines[at]!]
      : lines.slice(at, next);
  });
}

export function reflowOcrPages(pages: string[]): string {
  const lines = withoutPrintedEdges(pages).flatMap((page, index) =>
    page.map((text): PageLine => ({ text, page: index })),
  );
  return joinLines(withoutPageEdges(lines), OCR_RULES)
    .map(({ text }) => text)
    .join("\n\n");
}
