export type TextFix = "macintosh" | "windows-1252" | "marks";

const SOURCE_LABELS: Record<Exclude<TextFix, "marks">, string> = {
  macintosh: "macintosh",
  "windows-1252": "windows-1252",
};
const GOOD_LETTERS = /[áäčďéěíĺľňóôöőŕřšťúůüűýžąćęłńśźżÁÄČĎÉĚÍĹĽŇÓÔÖŐŔŘŠŤÚŮÜŰÝŽĄĆĘŁŃŚŹŻß]/g;
const ODD_SYMBOLS = /[¡-¿À-ÿ×÷ˆ-˝†-•‰-›⁄™∆√∞≈≠≤≥◊ﬁﬂ]/g;
const SPACING_MARKS: Record<string, string> = {
  ˇ: "̌",
  "´": "́",
  "¨": "̈",
  "˚": "̊",
  "¸": "̧",
};
const MARK_AFTER_LETTER = /([A-Za-z])[ˇ´¨˚¸]/g;
const LEADING_MARKS = /^[ˇ´¨˚¸\p{M}]+/u;
const ENDS_IN_LETTER = /\p{L}$/u;
const MIN_ODD_SYMBOLS = 5;

const reverseTables = new Map<string, Map<string, number>>();

export function reverseTable(label: string): Map<string, number> {
  let table = reverseTables.get(label);
  if (!table) {
    table = new Map();
    const decoder = new TextDecoder(label);
    for (let byte = 128; byte < 256; byte++) table.set(decoder.decode(new Uint8Array([byte])), byte);
    reverseTables.set(label, table);
  }
  return table;
}

function reinterpret(text: string, sourceLabel: string): string {
  const table = reverseTable(sourceLabel);
  const decoder = new TextDecoder("windows-1250");
  let output = "";
  let run: number[] = [];
  const flush = () => {
    if (run.length) output += decoder.decode(Uint8Array.from(run));
    run = [];
  };
  for (const char of text) {
    const code = char.charCodeAt(0);
    const byte = code < 128 ? code : table.get(char);
    if (byte === undefined) {
      flush();
      output += char;
    } else run.push(byte);
  }
  flush();
  return output;
}

function composeMarks(text: string): string {
  return text
    .replace(
      MARK_AFTER_LETTER,
      (match, letter: string) => letter + SPACING_MARKS[match.slice(letter.length)]!,
    )
    .normalize("NFC");
}

export function applyTextFix(text: string, fix: TextFix): string {
  return fix === "marks" ? composeMarks(text) : reinterpret(text, SOURCE_LABELS[fix]);
}

export interface TextRun {
  str: string;
  hasEOL: boolean;
}

export function fixTextRuns(runs: readonly TextRun[], fix: TextFix): string[] {
  const joined: string[] = [];
  let previous = -1;
  for (const { str, hasEOL } of runs) {
    const marks =
      previous >= 0 && ENDS_IN_LETTER.test(joined[previous]!) ? (LEADING_MARKS.exec(str)?.[0] ?? "") : "";
    if (marks) joined[previous] += marks;
    joined.push(str.slice(marks.length));
    if (hasEOL) previous = -1;
    else if (joined.at(-1)) previous = joined.length - 1;
  }
  return joined.map((run) => applyTextFix(run, fix));
}

function oddSymbolCount(text: string): number {
  return text.replace(GOOD_LETTERS, "").match(ODD_SYMBOLS)?.length ?? 0;
}

function score(text: string): number {
  return (text.match(GOOD_LETTERS)?.length ?? 0) - 2 * oddSymbolCount(text);
}

export function detectTextFix(sample: string): TextFix | null {
  if (oddSymbolCount(sample) < MIN_ODD_SYMBOLS) return null;
  let best: TextFix | null = null;
  let bestScore = score(sample);
  for (const fix of ["macintosh", "windows-1252", "marks"] as const) {
    const candidate = score(applyTextFix(sample, fix));
    if (candidate > bestScore) {
      best = fix;
      bestScore = candidate;
    }
  }
  return best;
}
