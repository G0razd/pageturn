import { EDGE_DEPTH, isNumberLine } from "./pageNumbers.ts";
import { repeatedLines } from "./repeatedLines.ts";

interface PageHead {
  at: number;
  title: string;
  number: number | null;
  cutsSentence: boolean;
}

const FEWEST_WITHOUT_NUMBER = 3;
const MISREAD_NUMBER = /^[\dIlO]{1,4}$/;

const numberIn = (word: string | undefined) =>
  word && MISREAD_NUMBER.test(word) ? Number(word.replace(/[Il]/g, "1").replace(/O/g, "0")) : null;

function titleAndNumber(line: string): Pick<PageHead, "title" | "number"> {
  const words = line.match(/[\p{L}\p{M}\d]+/gu) ?? [];
  const last = numberIn(words[words.length - 1]);
  if (last !== null) return { title: words.slice(0, -1).join(""), number: last };
  const first = numberIn(words[0]);
  return { title: words.slice(first === null ? 0 : 1).join(""), number: first };
}

function headOf(lines: string[], isHeading: (line: string) => boolean): PageHead | null {
  const shown = lines.flatMap((text, index) => (text ? [index] : []));
  const position = shown.slice(0, EDGE_DEPTH).findIndex((index) => !isNumberLine(lines[index]!));
  const at = shown[position];
  if (at === undefined || isHeading(lines[at]!)) return null;
  const head = titleAndNumber(lines[at]!);
  if (!/\p{L}/u.test(head.title)) return null;
  const below = shown.slice(position + 1).find((index) => !isNumberLine(lines[index]!));
  return { ...head, at, cutsSentence: below !== undefined && /^\p{Ll}/u.test(lines[below]!) };
}

function runningIn(group: number[], heads: (PageHead | null)[]): number[] {
  const numberOn = (page: number) => heads[page]!.number;
  if (group.every((page) => numberOn(page) === null))
    return group.length < FEWEST_WITHOUT_NUMBER ? [] : group.slice(1);
  return group.filter((page) =>
    group.some(
      (other) =>
        other !== page &&
        numberOn(page) !== null &&
        numberOn(other) !== null &&
        numberOn(page)! - numberOn(other)! === page - other,
    ),
  );
}

export function withoutPageHeads(pages: string[][], isHeading: (line: string) => boolean): string[][] {
  const heads = pages.map((lines) => headOf(lines, isHeading));
  const groups = repeatedLines(heads.map((head) => head?.title ?? null));
  const cutting = new Set(
    groups.flat().flatMap((page) => (heads[page]!.cutsSentence ? [heads[page]!.title] : [])),
  );
  const running = new Set(
    groups.filter(([page]) => cutting.has(heads[page!]!.title)).flatMap((group) => runningIn(group, heads)),
  );
  return pages.map((lines, page) =>
    running.has(page) ? lines.filter((_, index) => index !== heads[page]!.at) : lines,
  );
}
