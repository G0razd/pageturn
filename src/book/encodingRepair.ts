import { isCentralEuropean, mapBookText, repairC1Book } from "./c1Repair.ts";
import { reverseTable } from "./textEncoding.ts";
import { loadTextFixChoice, saveTextFixChoice } from "./textFixChoice.ts";
import type { ReflowBook } from "./types.ts";

export type EncodingRepair = "utf8" | "windows-1250" | "windows-1251" | "koi8-r";

export interface EncodingVerdict {
  repair: EncodingRepair;
  confident: boolean;
}

const MIN_UTF8_SEQUENCES = 3;
const MIN_LETTER_GAIN = 5;
const MIN_GAIN_SHARE = 0.005;
const MIN_SIGNATURE_LETTERS = 2;
const MIN_CYRILLIC_LETTERS = 20;
const MIN_LATIN1_LETTER_SHARE = 0.5;
const CENTRAL_EUROPEAN_LETTERS = /[čďěĺľňŕřšťůűőžąćęłńśźżČĎĚĹĽŇŔŘŠŤŮŰŐŽĄĆĘŁŃŚŹŻ]/g;
const CENTRAL_EUROPEAN_SIGNATURE = ["ì", "ø", "³", "¹", "¾"];
const COMMON_RUSSIAN = /[оеаинтсрвл]/g;
const LETTERS = /\p{L}/gu;
const NON_ASCII_LETTERS = /(?=\P{ASCII})\p{L}/gu;
const LATIN1_LETTERS = new RegExp(`[${String.fromCharCode(0xc0)}-${String.fromCharCode(0xff)}]`, "g");
const CYRILLIC_LANGUAGE = /^(?:ru|uk|be|bg|mk)\b/i;

const strictUtf8 = new TextDecoder("utf-8", { fatal: true });
const decoders = new Map<string, TextDecoder>();

function decoder(label: string): TextDecoder {
  let found = decoders.get(label);
  if (!found) {
    found = new TextDecoder(label);
    decoders.set(label, found);
  }
  return found;
}

function misreadByte(char: string): number | undefined {
  const code = char.charCodeAt(0);
  return code <= 0xff ? code : reverseTable("windows-1252").get(char);
}

function charsForBytes(from: number, to: number): string {
  let chars = "";
  for (let byte = from; byte <= to; byte++) {
    chars += String.fromCharCode(byte);
    const windows = decoder("windows-1252").decode(new Uint8Array([byte]));
    if (windows.charCodeAt(0) !== byte) chars += windows;
  }
  return chars;
}

let utf8Sequence: RegExp | undefined;
let highRun: RegExp | undefined;

function utf8SequencePattern(): RegExp {
  if (!utf8Sequence) {
    const tail = `[${charsForBytes(0x80, 0xbf)}]`;
    utf8Sequence = new RegExp(
      `[${charsForBytes(0xc2, 0xdf)}]${tail}|[${charsForBytes(0xe0, 0xef)}]${tail}{2}|[${charsForBytes(0xf0, 0xf4)}]${tail}{3}`,
      "g",
    );
  }
  utf8Sequence.lastIndex = 0;
  return utf8Sequence;
}

function highRunPattern(): RegExp {
  highRun ??= new RegExp(`[${charsForBytes(0x80, 0xff)}]+`, "g");
  highRun.lastIndex = 0;
  return highRun;
}

function toBytes(text: string): Uint8Array {
  return Uint8Array.from(text, (char) => misreadByte(char) ?? 0x3f);
}

function decodeUtf8Sequence(sequence: string): string | null {
  try {
    return strictUtf8.decode(toBytes(sequence));
  } catch {
    return null;
  }
}

export function repairUtf8(text: string): string {
  return text.replace(utf8SequencePattern(), (sequence) => decodeUtf8Sequence(sequence) ?? sequence);
}

function countUtf8Sequences(text: string): number {
  return (
    text.match(utf8SequencePattern())?.filter((sequence) => decodeUtf8Sequence(sequence) !== null).length ?? 0
  );
}

function reread(text: string, label: string): string {
  return text.replace(highRunPattern(), (run) => decoder(label).decode(toBytes(run)));
}

export function applyEncodingRepair(text: string, repair: EncodingRepair): string {
  return repair === "utf8" ? repairUtf8(text) : reread(text, repair);
}

function count(text: string, pattern: RegExp): number {
  return text.match(pattern)?.length ?? 0;
}

function detectUtf8(sample: string): EncodingVerdict | null {
  const sequences = countUtf8Sequences(sample);
  if (!sequences) return null;
  const otherLetters = count(sample.replace(utf8SequencePattern(), ""), NON_ASCII_LETTERS);
  return { repair: "utf8", confident: sequences >= MIN_UTF8_SEQUENCES && sequences >= otherLetters };
}

function detectCentralEuropean(sample: string, language?: string): EncodingVerdict | null {
  const gain =
    count(reread(sample, "windows-1250"), CENTRAL_EUROPEAN_LETTERS) - count(sample, CENTRAL_EUROPEAN_LETTERS);
  if (gain < MIN_LETTER_GAIN || gain < MIN_GAIN_SHARE * count(sample, LETTERS)) return null;
  if (isCentralEuropean(language)) return { repair: "windows-1250", confident: true };
  const signature = CENTRAL_EUROPEAN_SIGNATURE.filter((letter) => sample.includes(letter)).length;
  return signature >= MIN_SIGNATURE_LETTERS ? { repair: "windows-1250", confident: false } : null;
}

function detectCyrillic(sample: string, language?: string): EncodingVerdict | null {
  if (language && !CYRILLIC_LANGUAGE.test(language)) return null;
  const letters = count(sample, LETTERS);
  if (letters < MIN_CYRILLIC_LETTERS || count(sample, LATIN1_LETTERS) < MIN_LATIN1_LETTER_SHARE * letters) {
    return null;
  }
  const windows = count(reread(sample, "windows-1251"), COMMON_RUSSIAN);
  const koi8 = count(reread(sample, "koi8-r"), COMMON_RUSSIAN);
  return { repair: koi8 > windows ? "koi8-r" : "windows-1251", confident: true };
}

export function detectEncodingRepair(sample: string, language?: string): EncodingVerdict | null {
  const utf8 = detectUtf8(sample);
  if (utf8?.confident) return utf8;
  return detectCyrillic(sample, language) ?? detectCentralEuropean(sample, language) ?? utf8;
}

function bookSample(book: ReflowBook): string {
  return [book.title, book.author, ...book.chapters.map((chapter) => chapter.text)].join("\n");
}

function bookKey(book: ReflowBook): string {
  return `${book.format}:${book.title}:${book.author}:${book.chapters.length}`;
}

export function repairBookEncoding(book: ReflowBook): ReflowBook {
  const original = repairC1Book(book);
  const verdict = detectEncodingRepair(bookSample(book), book.language);
  if (!verdict) return original;
  const fixed = repairC1Book(mapBookText(book, (text) => applyEncodingRepair(text, verdict.repair)));
  if (fixed.chapters.every((chapter, index) => chapter.text === original.chapters[index]!.text))
    return original;
  const key = bookKey(book);
  let enabled = loadTextFixChoice(key) ?? verdict.confident;
  const shown = (on: boolean) => {
    const { title, author, chapters, toc } = on ? fixed : original;
    return { title, author, chapters, toc };
  };
  const result: ReflowBook = {
    ...original,
    ...shown(enabled),
    textFix: {
      fix: verdict.repair,
      isEnabled: () => enabled,
      setEnabled(value) {
        enabled = value;
        saveTextFixChoice(key, value);
        Object.assign(result, shown(value));
      },
    },
  };
  return result;
}
