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
}

const EDGE_ROUNDS = 2;
const NEARBY_PAGES = [-2, -1, 1, 2];

const trimmedLines = (text: string) => {
  const trimmed = text.trim();
  return trimmed ? trimmed.split("\n").map((line) => line.trim()) : [];
};

const numberOffset = (line: string, page: number) => Number(/\d+/.exec(line)![0]) - page;

const edgeKey = (line: string, page: number) =>
  PAGE_NUMBER.test(line) ? `# ${numberOffset(line, page)}` : line.replace(/^\d+\s+|\s+\d+$/g, "");

function keysRepeatedNearby(edges: (string | undefined)[][]): Set<string>[] {
  const keys = edges.map(
    (lines, page) => new Set(lines.flatMap((line) => (line ? [edgeKey(line, page)] : []))),
  );
  return keys.map(
    (own, page) =>
      new Set([...own].filter((key) => NEARBY_PAGES.some((distance) => keys[page + distance]?.has(key)))),
  );
}

const numberIn = (line: string | undefined) => (line && PAGE_NUMBER.test(line) ? line : undefined);

const withoutNumbers = (lines: string[]) => lines.filter((line) => !PAGE_NUMBER.test(line));

function peelEdges(pages: Page[]): Page[] {
  const tops = pages.map(({ lines }) => lines[0]);
  const bottoms = pages.map(({ lines }) => lines[lines.length - 1]);
  const topKeys = keysRepeatedNearby(tops.map((top, page) => [top, numberIn(bottoms[page])]));
  const bottomKeys = keysRepeatedNearby(bottoms.map((bottom, page) => [bottom, numberIn(tops[page])]));
  return pages.map(({ lines, headers, footers }, page) => {
    const repeats = (line: string | undefined, keys: Set<string>[]) =>
      !!line && keys[page]!.has(edgeKey(line, page));
    const top = repeats(lines[0], topKeys) ? lines.slice(0, 1) : [];
    const rest = lines.slice(top.length);
    const bottom = repeats(rest[rest.length - 1], bottomKeys) ? rest.slice(-1) : [];
    return {
      lines: trimmedLines(rest.slice(0, rest.length - bottom.length).join("\n")),
      headers: [...headers, ...withoutNumbers(top)],
      footers: [...withoutNumbers(bottom), ...footers],
    };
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
  let pages = texts.map((text): Page => ({
    lines: trimmedLines(text),
    headers: [],
    footers: [],
  }));
  for (let round = 0; round < EDGE_ROUNDS; round++) pages = peelEdges(pages);
  const lines = pages.flatMap((page, index) => page.lines.map((text): PageLine => ({ text, page: index })));
  return withHeaders(joinLines(lines, PDF_RULES), pages);
}
