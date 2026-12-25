import { declaredCharset, decodeDamagedUtf8, decodeDeclared, markedCharset } from "./charset.ts";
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

function headingOf(line: string): string | null {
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

const PAGE_NUMBER = /^[-–—.\s]*\d{1,4}[-–—.\s]*$/;
const CHAPTER_NUMBER = /^\d{1,3}\.?$/;
const DIALOGUE_START = /^(?:[“„"–—»]|>>|,,|-\s)/;
const SENTENCE_END = /[.!?…:”“"«<]$/;
const SHORT_LINE_RATIO = 0.6;

function dropPageNumbers(page: string): string[] {
  const lines = page
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim());
  const first = lines.findIndex(Boolean);
  if (first < 0) return [];
  const last = lines.length - 1 - [...lines].reverse().findIndex(Boolean);
  return lines.filter((line, index) => !((index === first || index === last) && PAGE_NUMBER.test(line)));
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

export function reflowOcrPages(pages: string[]): string {
  const lines = pages.flatMap(dropPageNumbers);
  const typical = median(lines.filter(Boolean).map((line) => line.length));
  const paragraphs: string[] = [];
  let current = "";
  let previous = "";
  const flush = () => {
    if (current) paragraphs.push(current);
    current = "";
  };
  lines.forEach((line, index) => {
    if (!line) {
      flush();
      previous = "";
      return;
    }
    const isolated = !lines[index - 1] && !lines[index + 1];
    if (isolated && CHAPTER_NUMBER.test(line)) {
      flush();
      paragraphs.push(`# ${line.replace(/\.$/, "")}`);
      previous = "";
      return;
    }
    if (headingOf(line)) {
      flush();
      paragraphs.push(line);
      previous = "";
      return;
    }
    const shortEnd = previous.length < typical * SHORT_LINE_RATIO && SENTENCE_END.test(previous);
    if (current && (shortEnd || DIALOGUE_START.test(line))) flush();
    if (!current) current = line;
    else if (previous.endsWith("-") && /^\p{Ll}/u.test(line)) current = current.slice(0, -1) + line;
    else current += ` ${line}`;
    previous = line;
  });
  flush();
  return paragraphs.join("\n\n");
}
