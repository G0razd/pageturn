import { describe, expect, it } from "vitest";
import { openBook } from "../src/book/open.ts";
import type { PagedBook } from "../src/book/types.ts";
import { pageParagraphs } from "../src/export/pageParagraphs.ts";
import { pdfFile, prepareNodePdf, type PdfFileLine } from "./pdfFile.ts";

const TEXT = "the rain went on";

type Edges = { top?: string[]; bottom?: string[] };

const book = (count: number, edgesOf: (page: number) => Edges) =>
  Array.from({ length: count }, (_, page) => {
    const { top = [], bottom = [] } = edgesOf(page);
    return [...top, TEXT, ...bottom].join("\n");
  });

const leftIn = (pages: string[]) =>
  pageParagraphs(pages)
    .map(({ text }) => text)
    .join(" ")
    .replaceAll(TEXT, "")
    .split(/\s+/)
    .filter(Boolean);

const listed = (texts: Record<number, string>, page: number) => (texts[page] ? [texts[page]] : []);

describe("years alone on the last line of a page", () => {
  const YEARS = { 3: "1914", 4: "1915" };

  it("stay in a book without page numbers", () => {
    expect(leftIn(book(8, (page) => ({ bottom: listed(YEARS, page) })))).toEqual(["1914", "1915"]);
  });

  it("stay when they are all the numbers two pages have", () => {
    expect(leftIn([`${TEXT}\n1914`, `${TEXT}\n1915`])).toEqual(["1914", "1915"]);
  });

  it("stay when the page number is above the text", () => {
    const pages = book(8, (page) => ({ top: [`${page + 11}`], bottom: listed(YEARS, page) }));
    expect(leftIn(pages)).toEqual(["1914", "1915"]);
  });

  it("stay when the page number is below them", () => {
    const pages = book(8, (page) => ({ bottom: [...listed(YEARS, page), "", `${page + 11}`] }));
    expect(leftIn(pages)).toEqual(["1914", "1915"]);
  });

  it("stay on pages whose own number is missing", () => {
    const pages = book(12, (page) => ({
      bottom: page === 5 ? ["1914"] : page === 6 ? ["1915"] : [`${page + 1}`],
    }));
    expect(leftIn(pages)).toEqual(["1914", "1915"]);
  });
});

describe("years above the text of each page", () => {
  it("stay in an appendix after the last numbered page", () => {
    const pages = book(20, (page) => (page < 14 ? { bottom: [`${page + 1}`] } : { top: [`${1900 + page}`] }));
    expect(leftIn(pages)).toEqual(["1914", "1915", "1916", "1917", "1918", "1919"]);
  });

  it("stay in the middle of a book without page numbers", () => {
    const pages = book(20, (page) => (page > 5 && page < 12 ? { top: [`${1900 + page}`] } : {}));
    expect(leftIn(pages)).toEqual(["1906", "1907", "1908", "1909", "1910", "1911"]);
  });
});

describe("chapter numbers", () => {
  it("stay when chapters of one page follow each other", () => {
    const pages = book(10, (page) => ({
      top: page < 3 ? [`${page + 1}`] : [],
      bottom: [`${page + 7}`],
    }));
    expect(leftIn(pages)).toEqual(["1", "2", "3"]);
  });

  it("stay when every page has one, in Roman numerals above and a page number below", () => {
    const numerals = ["I", "II", "III", "IV", "V", "VI"];
    const pages = book(6, (page) => ({ top: [numerals[page]!], bottom: [`${page + 9}`] }));
    expect(leftIn(pages)).toEqual(numerals);
  });

  it("stay under a page number and a running header", () => {
    const numerals = ["I", "II", "III", "IV", "V", "VI"];
    const pages = book(6, (page) => ({ top: [numerals[page]!], bottom: [`${page + 9}`, "Harbour Press"] }));
    expect(leftIn(pages).filter((word) => !/Harbour|Press/.test(word))).toEqual(numerals);
  });

  it("stay when the number of the chapter is also the number of the page", () => {
    const pages = book(6, (page) => ({ top: page === 4 ? ["5"] : [], bottom: [`${page + 1}`] }));
    expect(leftIn(pages)).toEqual(["5"]);
  });

  it("stay in Roman numerals that are also the number of the page", () => {
    const unnumbered = book(8, (page) => (page === 4 ? { top: ["V"] } : { bottom: [`${page + 1}`] }));
    expect(leftIn(unnumbered)).toEqual(["V"]);
    const below = book(8, (page) => ({ top: [`${page + 1}`], bottom: page === 4 ? ["V"] : [] }));
    expect(leftIn(below)).toEqual(["V"]);
  });

  it("stay when only pages far apart have one", () => {
    const chapters = { 2: "3", 11: "12" };
    expect(leftIn(book(14, (page) => ({ top: listed(chapters, page) })))).toEqual(["3", "12"]);
  });

  it("stay when nothing tells them from the page numbers", () => {
    const pages = book(4, (page) => ({ top: [`${page + 1}`], bottom: [`${page + 9}`] }));
    expect(leftIn(pages)).toEqual(["1", "9", "2", "10", "3", "11", "4", "12"]);
  });
});

describe("page numbers", () => {
  it("go when some pages have none and the first pages are not counted", () => {
    const pages = book(20, (page) => ({ bottom: page < 3 || page % 5 === 0 ? [] : [`${page - 2}`] }));
    expect(leftIn(pages)).toEqual([]);
  });

  it("go when they stand now above, now below the text", () => {
    const pages = book(8, (page) => (page % 3 ? { top: [`${page + 1}`] } : { bottom: [`${page + 1}`] }));
    expect(leftIn(pages)).toEqual([]);
  });

  it("go in a preface with Roman numbers and in the book after it", () => {
    const preface = ["v", "vi", "vii", "viii"];
    const pages = book(16, (page) => ({
      bottom: page < 2 ? [] : page < 6 ? [preface[page - 2]!] : [`${page - 5}`],
    }));
    expect(leftIn(pages)).toEqual([]);
  });

  it("go when the count runs on from Roman to Arabic", () => {
    const preface = ["i", "ii", "iii", "iv"];
    expect(leftIn(book(9, (page) => ({ bottom: [preface[page] ?? `${page + 1}`] })))).toEqual([]);
  });

  it("go on both sides of a plate that is not counted", () => {
    const pages = book(15, (page) => ({
      bottom: page === 9 ? [] : [`${page < 9 ? page + 1 : page}`],
    }));
    expect(leftIn(pages)).toEqual([]);
  });

  it("go when they pass a thousand, as in a journal", () => {
    expect(leftIn(book(7, (page) => ({ bottom: [`${page + 1911}`] })))).toEqual([]);
    const plates = book(12, (page) => ({ bottom: [`${page < 7 ? page + 1911 : page + 1913}`] }));
    expect(leftIn(plates)).toEqual([]);
  });

  it("go when a list of numbers stands right above them", () => {
    const pages = book(2, (page) => ({ bottom: [`${page + 31}`, `${page + 1}`] }));
    expect(leftIn(pages)).toEqual(["31", "32"]);
  });
});

describe("numbers in a PDF", () => {
  const exported = async (pages: (string | PdfFileLine)[][]) => {
    await prepareNodePdf();
    const pdf = (await openBook(pdfFile(pages), "years.pdf")) as PagedBook;
    return leftIn(await Promise.all(pages.map((_, page) => pdf.paragraphText!(page))));
  };

  it("stay when they end the text and go when a gap sets them apart", async () => {
    const page = (number: string, gap: number) => [TEXT, TEXT, TEXT, { text: number, gap }];
    expect(await exported([page("1914", 0), page("1915", 0)])).toEqual(["1914", "1915"]);
    expect(await exported([page("1914", 20), page("1915", 20)])).toEqual([]);
  });
});
