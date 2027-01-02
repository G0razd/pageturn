import { median, startsLowercase } from "./text.ts";

export interface PdfRun {
  str: string;
  hasEOL: boolean;
  dir: string;
  transform: number[];
  height: number;
  fontName: string;
}

interface Place {
  x: number;
  y: number;
  height: number;
  leftToRight: boolean;
}

interface PdfLine {
  text: string;
  place: Place | null;
}

interface PlacedLine extends PdfLine {
  index: number;
  leading: number | null;
}

const LEAST_LEADING = 0.7;
const LOOSE_LEADING = 1.3;
const LEAST_INDENT = 0.8;
const SAME_HEIGHT = 0.05;
const LIST_MARK = /^(?:[•◦▪‣*–—-]|\[?\d+[\].)]?)\s/;
const FINISHED = /[.!?…:”“"«<][’')\]»\d*†‡]*$/;

function placeOf(runs: PdfRun[], isVertical: (fontName: string) => boolean): Place | null {
  const shown = runs.filter(({ str }) => str.trim());
  const [first] = shown;
  if (!first) return null;
  const main = shown.reduce((longest, run) => (run.str.length > longest.str.length ? run : longest));
  if (main.transform[1] !== 0 || main.height <= 0 || isVertical(main.fontName)) return null;
  return {
    x: first.transform[4]!,
    y: main.transform[5]!,
    height: main.height,
    leftToRight: shown.every(({ dir }) => dir === "ltr"),
  };
}

export function pdfLines(runs: PdfRun[], isVertical: (fontName: string) => boolean = () => false): PdfLine[] {
  const lines: PdfRun[][] = [[]];
  for (const run of runs) {
    lines[lines.length - 1]!.push(run);
    if (run.hasEOL) lines.push([]);
  }
  return lines.map((line) => ({
    text: line.map(({ str }) => str).join(""),
    place: placeOf(line, isVertical),
  }));
}

function leadingBetween(above: Place | null | undefined, below: Place | null): number | null {
  if (!above || !below) return null;
  const leading = (above.y - below.y) / below.height;
  return leading >= LEAST_LEADING ? leading : null;
}

function hasGapAbove(lines: PlacedLine[], at: number): boolean {
  const { place, leading } = lines[at]!;
  if (!place || leading === null) return false;
  const alike = lines.flatMap((line) =>
    line.place && Math.abs(line.place.height / place.height - 1) <= SAME_HEIGHT ? (line.leading ?? []) : [],
  );
  const nearby = [lines[at - 1]?.leading, lines[at + 1]?.leading].flatMap((value) => value ?? []);
  return leading > LOOSE_LEADING * Math.min(median(alike), ...nearby);
}

function isIndentedAfterSentence(lines: PlacedLine[], at: number): boolean {
  const { place, leading } = lines[at]!;
  const previous = lines[at - 1];
  if (!place?.leftToRight || leading === null || !previous?.place?.leftToRight) return false;
  if (!FINISHED.test(previous.text.trim())) return false;
  const least = LEAST_INDENT * place.height;
  const step = place.x - previous.place.x;
  if (step > least) return !LIST_MARK.test(previous.text.trim());
  const next = lines[at + 1];
  return Math.abs(step) <= least && !!next?.place && next.leading !== null && place.x - next.place.x > least;
}

export function paragraphStarts(lines: PdfLine[]): number[] {
  const shown = lines
    .map((line, index) => ({ ...line, index }))
    .filter(({ text }) => text.trim())
    .map((line, at, all) => ({ ...line, leading: leadingBetween(all[at - 1]?.place, line.place) }));
  return shown
    .filter(
      ({ text }, at) =>
        !startsLowercase(text.trim()) && (hasGapAbove(shown, at) || isIndentedAfterSentence(shown, at)),
    )
    .map(({ index }) => index);
}

export function textWithParagraphs(lines: PdfLine[]): string {
  const starts = new Set(paragraphStarts(lines));
  return lines.map(({ text }, index) => (starts.has(index) ? `\n${text}` : text)).join("\n");
}
