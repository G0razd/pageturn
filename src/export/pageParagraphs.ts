import {
  DIALOGUE_START,
  headingOf,
  isShortLine,
  joinLines,
  SENTENCE_END,
  startsLowercase,
  type JoinRules,
  type PageLine,
  type PageParagraph,
} from "../book/text.ts";
import { EDGE_DEPTH, isNumberLine, isPageNumber, printedPageNumbers } from "./pageNumbers.ts";

const PDF_RULES: JoinRules = {
  wordBreak: /\p{L}-$/u,
  chapterNumber: (text) => text,
  startsHeading: ({ text }, previous, typical) =>
    headingOf(text) !== null && (!previous || endsSentence(previous, typical)),
  startsParagraph: (line, previous, typical) => {
    if (DIALOGUE_START.test(line.text)) return endsSentence(previous, typical);
    if (startsLowercase(line.text)) return false;
    if (isShortLine(previous.text, typical)) return true;
    if (!SENTENCE_END.test(previous.text)) return false;
    return line.page !== previous.page || hadRoomFor(line.text, previous.text, typical);
  },
};

const endsSentence = ({ text }: PageLine, typical: number) =>
  SENTENCE_END.test(text) || isShortLine(text, typical);

const hadRoomFor = (next: string, previous: string, typical: number) =>
  `${previous} ${next.split(" ", 1)[0]}`.length < typical;

interface Page {
  lines: string[];
  headers: string[];
  footers: string[];
  printedNumber: ReturnType<typeof printedPageNumbers>[number];
}

const NEARBY_PAGES = [-2, -1, 1, 2];

const trimmedLines = (text: string) => {
  const trimmed = text.trim();
  return trimmed ? trimmed.split("\n").map((line) => line.trim()) : [];
};

const edgeKey = (line: string) => line.replace(/^\d+\s+|\s+\d+$/g, "");

function repeatsNearby(edges: (string | undefined)[]): boolean[] {
  const keys = edges.map((line) => (line && !isNumberLine(line) ? edgeKey(line) : null));
  return keys.map(
    (key, page) => key !== null && NEARBY_PAGES.some((distance) => keys[page + distance] === key),
  );
}

function withoutPageNumber(page: Page): Page {
  const { lines, printedNumber } = page;
  const isPrinted = (line: string | undefined) => !!line && isPageNumber(line, printedNumber);
  const kept = isPrinted(lines[lines.length - 1])
    ? lines.slice(0, -1)
    : isPrinted(lines[0])
      ? lines.slice(1)
      : null;
  return kept ? { ...page, lines: trimmedLines(kept.join("\n")), printedNumber: null } : page;
}

function peelEdges(pages: Page[]): Page[] {
  const topRepeats = repeatsNearby(pages.map(({ lines }) => lines[0]));
  const bottomRepeats = repeatsNearby(pages.map(({ lines }) => lines[lines.length - 1]));
  return pages.map((page, index) => {
    const top = topRepeats[index] ? page.lines.slice(0, 1) : [];
    const rest = page.lines.slice(top.length);
    const bottom = bottomRepeats[index] ? rest.slice(-1) : [];
    return withoutPageNumber({
      ...page,
      lines: trimmedLines(rest.slice(0, rest.length - bottom.length).join("\n")),
      headers: [...page.headers, ...top],
      footers: [...bottom, ...page.footers],
    });
  });
}

function withHeaders(body: PageParagraph[], pages: Page[]): PageParagraph[] {
  const result: PageParagraph[] = [];
  let next = 0;
  const addBodyWhile = (isEarlier: (page: number) => boolean) => {
    while (next < body.length && isEarlier(body[next]!.page)) result.push(body[next++]!);
  };
  pages.forEach(({ lines, headers, footers }, page) => {
    const add = (text: string, index: number) =>
      result.push({ text, page, pageStarts: lines.length || index ? [] : [{ page, offset: 0 }] });
    addBodyWhile((start) => start < page);
    headers.forEach(add);
    addBodyWhile((start) => start <= page);
    footers.forEach((text, index) => add(text, index + headers.length));
  });
  return result;
}

export function pageParagraphs(texts: string[]): PageParagraph[] {
  const textLines = texts.map(trimmedLines);
  const printedNumbers = printedPageNumbers(textLines);
  let pages = textLines.map((lines, page): Page => ({
    lines,
    headers: [],
    footers: [],
    printedNumber: printedNumbers[page]!,
  }));
  for (let round = 0; round < EDGE_DEPTH; round++) pages = peelEdges(pages);
  const lines = pages.flatMap((page, index) => page.lines.map((text): PageLine => ({ text, page: index })));
  return withHeaders(joinLines(lines, PDF_RULES), pages);
}
