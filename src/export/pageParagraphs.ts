import { EDGE_DEPTH, isNumberLine, printedPageNumbers, withoutPageNumber } from "../book/pageNumbers.ts";
import { repeatedLines } from "../book/repeatedLines.ts";
import {
  DIALOGUE_START,
  headingOf,
  isShortLine,
  joinLines,
  SENTENCE_END,
  startsLowercase,
  trimmedLines,
  type JoinRules,
  type PageLine,
  type PageParagraph,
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

const edgeKey = (line: string) => line.replace(/^\d+\s+|\s+\d+$/g, "");

function repeatsNearby(edges: (string | undefined)[]): boolean[] {
  const keys = edges.map((line) => (line && !isNumberLine(line) ? edgeKey(line) : null));
  const repeated = new Set(repeatedLines(keys).flat());
  return keys.map((_, page) => repeated.has(page));
}

function peelPageNumber(page: Page): Page {
  const kept = withoutPageNumber(page.lines, page.printedNumber);
  return kept === page.lines ? page : { ...page, lines: trimmedLines(kept.join("\n")), printedNumber: null };
}

function peelEdges(pages: Page[]): Page[] {
  const topRepeats = repeatsNearby(pages.map(({ lines }) => lines[0]));
  const bottomRepeats = repeatsNearby(pages.map(({ lines }) => lines[lines.length - 1]));
  return pages.map((page, index) => {
    const top = topRepeats[index] ? page.lines.slice(0, 1) : [];
    const rest = page.lines.slice(top.length);
    const bottom = bottomRepeats[index] ? rest.slice(-1) : [];
    return peelPageNumber({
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
