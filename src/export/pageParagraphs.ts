import {
  DIALOGUE_START,
  headingOf,
  isShortLine,
  joinLines,
  PAGE_NUMBER,
  SENTENCE_END,
  startsLowercase,
  type JoinRules,
  type PageLine,
} from "../book/text.ts";

const PDF_RULES: JoinRules = {
  wordBreak: /\p{L}-$/u,
  chapterNumber: (text) => text,
  startsHeading: ({ text }, previous, typical) =>
    headingOf(text) !== null && (!previous || endsSentence(previous, typical)),
  startsParagraph: (line, previous, typical) => {
    if (DIALOGUE_START.test(line.text)) return endsSentence(previous, typical);
    if (startsLowercase(line.text)) return false;
    if (isShortLine(previous.text, typical)) return true;
    return line.page !== previous.page && SENTENCE_END.test(previous.text);
  },
};

const endsSentence = ({ text }: PageLine, typical: number) =>
  SENTENCE_END.test(text) || isShortLine(text, typical);

const edgesOf = (lines: string[]) => new Set([0, lines.length - 1]);

const numberOffset = (line: string, page: number) => Number(/\d+/.exec(line)![0]) - page;

function countingOffsets(pages: string[][]): Set<number> {
  const seen = new Set<number>();
  const counting = new Set<number>();
  pages.forEach((lines, page) => {
    const numbers = [...edgesOf(lines)]
      .map((index) => lines[index]!)
      .filter((line) => PAGE_NUMBER.test(line));
    for (const offset of new Set(numbers.map((line) => numberOffset(line, page)))) {
      if (seen.has(offset)) counting.add(offset);
      seen.add(offset);
    }
  });
  return counting;
}

function linesOf(lines: string[], page: number, counting: Set<number>): string[] {
  const edges = edgesOf(lines);
  const isPageNumber = (line: string, index: number) =>
    edges.has(index) && PAGE_NUMBER.test(line) && counting.has(numberOffset(line, page));
  const text = lines
    .filter((line, index) => !isPageNumber(line, index))
    .join("\n")
    .trim();
  return text ? text.split("\n").map((line) => line.trim()) : [];
}

export function pageParagraphs(pages: string[]) {
  const written = pages.map((page) => page.trim().split("\n"));
  const counting = countingOffsets(written);
  const lines = written.flatMap((page, index) =>
    linesOf(page, index, counting).map((text): PageLine => ({ text, page: index })),
  );
  return joinLines(lines, PDF_RULES);
}
