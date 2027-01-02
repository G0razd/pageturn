interface NumberLine {
  value: number;
  isRoman: boolean;
}

interface EdgeNumber extends NumberLine {
  page: number;
  depth: number;
  isApart: boolean;
}

interface Run {
  numbers: Map<number, number>;
  first: number;
  last: number;
  isRoman: boolean;
  isOutermost: boolean;
  isApart: boolean;
  couldBeYears: boolean;
}

export const EDGE_DEPTH = 2;
const NEARBY_PAGES = [-2, -1, 1, 2];
const FIRST_YEAR = 1000;
const LAST_YEAR = 2100;
const LONG_RUN = 5;
const PAGE_NUMBER = /^[-–—.\s]*\d{1,4}[-–—.\s]*$/;
const ROMAN_PAGE_NUMBER = /^[-–—.\s]*((?=[ivxlc])c{0,3}(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3}))[-–—.\s]*$/i;
const ROMAN_VALUES: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100 };

function numberLine(line: string): NumberLine | null {
  if (PAGE_NUMBER.test(line)) return { value: Number(/\d+/.exec(line)![0]), isRoman: false };
  const roman = ROMAN_PAGE_NUMBER.exec(line)?.[1]?.toLowerCase();
  if (!roman) return null;
  const values = [...roman].map((letter) => ROMAN_VALUES[letter]!);
  const value = values.reduce(
    (sum, each, index) => sum + (each < (values[index + 1] ?? 0) ? -each : each),
    0,
  );
  return { value, isRoman: true };
}

export const isNumberLine = (line: string) => numberLine(line) !== null;

function isPageNumber(line: string, expected: NumberLine | null): boolean {
  const found = numberLine(line);
  return !!found && found.value === expected?.value && found.isRoman === expected.isRoman;
}

export function withoutPageNumber(lines: string[], printed: NumberLine | null): string[] {
  const edges = [lines.findLastIndex(Boolean), lines.findIndex(Boolean)];
  const printedAt = edges.find((index) => index >= 0 && isPageNumber(lines[index]!, printed));
  return printedAt === undefined ? lines : lines.filter((_, index) => index !== printedAt);
}

function edgeNumbers(lines: string[], page: number): EdgeNumber[] {
  const shown = lines.flatMap((text, index) => (text ? [{ text, isApart: lines[index - 1] === "" }] : []));
  return shown.flatMap(({ text, isApart }, index) => {
    const fromEnd = shown.length - 1 - index;
    const depth = Math.min(index, fromEnd);
    const number = depth < EDGE_DEPTH ? numberLine(text) : null;
    return number ? [{ ...number, page, depth, isApart: isApart && fromEnd <= index }] : [];
  });
}

function runOf(numbers: EdgeNumber[]): Run | null {
  const pages = new Set(numbers.map(({ page }) => page));
  const near = numbers.filter(({ page }) => NEARBY_PAGES.some((distance) => pages.has(page + distance)));
  if (!near.length) return null;
  return {
    numbers: new Map(near.map(({ page, value }) => [page, value])),
    first: near[0]!.page,
    last: near[near.length - 1]!.page,
    isRoman: near[0]!.isRoman,
    isOutermost: near.some(({ depth }) => depth === 0),
    isApart: near.some(({ isApart }) => isApart),
    couldBeYears: near.every(({ value, isRoman }) => !isRoman && value >= FIRST_YEAR && value <= LAST_YEAR),
  };
}

function runsIn(pages: string[][]): Run[] {
  const byOffset = new Map<string, EdgeNumber[]>();
  for (const number of pages.flatMap(edgeNumbers)) {
    const key = `${number.isRoman} ${number.value - number.page}`;
    byOffset.set(key, [...(byOffset.get(key) ?? []), number]);
  }
  return [...byOffset.values()].flatMap((numbers) => runOf(numbers) ?? []);
}

const isLikelyYears = (run: Run) => run.couldBeYears && !run.isApart && run.numbers.size < LONG_RUN;

const overlaps = (a: Run, b: Run) => a.first <= b.last && b.first <= a.last;

function yieldsTo(run: Run, other: Run): boolean {
  if (run.numbers.size !== other.numbers.size) return run.numbers.size < other.numbers.size;
  if (run.isRoman !== other.isRoman) return run.isRoman;
  return !run.isOutermost || other.isOutermost;
}

function unnumberedAround(run: Run, stronger: Run[], pages: string[][]): number {
  const countFrom = (start: number, step: number) => {
    let count = 0;
    for (let page = start; page >= 0 && page < pages.length; page += step) {
      if (stronger.some(({ first, last }) => page >= first && page <= last)) break;
      if (pages[page]!.length) count++;
    }
    return count;
  };
  return countFrom(run.first - 1, -1) + countFrom(run.last + 1, 1);
}

function countsPages(run: Run, runs: Run[], pages: string[][]): boolean {
  const stronger = runs.filter((other) => other !== run && yieldsTo(run, other));
  if (stronger.some((other) => overlaps(run, other) || (run.couldBeYears && !other.couldBeYears)))
    return false;
  return run.numbers.size > unnumberedAround(run, stronger, pages);
}

export function printedPageNumbers(pages: string[][]): (NumberLine | null)[] {
  const runs = runsIn(pages).filter((run) => !isLikelyYears(run));
  const counting = runs.filter((run) => countsPages(run, runs, pages));
  return pages.map((_, page) => {
    const run = counting.find(({ numbers }) => numbers.has(page));
    return run ? { value: run.numbers.get(page)!, isRoman: run.isRoman } : null;
  });
}
