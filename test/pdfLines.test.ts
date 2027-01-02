import { describe, expect, it } from "vitest";
import { paragraphStarts, pdfLines, textWithParagraphs, type PdfRun } from "../src/book/pdfLines.ts";

type Line = [text: string, x: number, y: number, more?: Partial<PdfRun>];

const runs = (...lines: Line[]): PdfRun[] =>
  lines.map(([str, x, y, more]) => ({
    str,
    hasEOL: true,
    dir: "ltr",
    transform: [12, 0, 0, 12, x, y],
    height: 12,
    fontName: "f1",
    ...more,
  }));

const startsOf = (...lines: Line[]) => paragraphStarts(pdfLines(runs(...lines)));

describe("an indented line", () => {
  it("starts a paragraph after a finished sentence", () => {
    expect(
      startsOf(
        ["One.", 40, 700],
        ["Two", 58, 684],
        ["more.", 40, 668],
        ["Three", 58, 652],
        ["end.", 40, 636],
      ),
    ).toEqual([1, 3]);
  });

  it.each(["sea.12", "sea.)", "sea.\u2019", "sea?\u201D", "sea:"])("starts a paragraph after %s", (end) => {
    expect(startsOf([end, 40, 700], ["Two", 58, 684])).toEqual([1]);
  });

  it("does not start one in the middle of a sentence, as in a list with hanging lines", () => {
    expect(startsOf(["A history of", 40, 700], ["London", 58, 684], ["A walk in", 40, 668])).toEqual([]);
  });

  it.each(["[32] Ann Author.", "3. First.", "4) First.", "12 Ann Author.", "\u2022 First.", "- First."])(
    "does not start one inside the list item %s",
    (item) => {
      expect(startsOf([item, 40, 700], ["Second", 58, 684])).toEqual([]);
    },
  );

  it("starts one after a line that begins with a number of the text", () => {
    expect(startsOf(["3.14 is pi.", 40, 700], ["Second", 58, 684])).toEqual([1]);
  });

  it("does not start one at a lowercase word or a step of a few points", () => {
    expect(startsOf(["One.", 40, 700], ["two", 58, 684])).toEqual([]);
    expect(startsOf(["One.", 40, 700], ["Two", 49, 684])).toEqual([]);
  });

  it("starts one after a paragraph of a single line", () => {
    expect(startsOf(["One.", 40, 700], ["Two.", 58, 684], ["Three", 58, 668], ["end.", 40, 652])).toEqual([
      1, 2,
    ]);
  });

  it("keeps the lines of an indented quotation together", () => {
    expect(
      startsOf(["He wrote:", 40, 700], ["Dear.", 58, 684], ["London", 58, 668], ["Is far.", 58, 652]),
    ).toEqual([1]);
  });

  it("is not seen at the top of the next column, in the same row or in text from right to left", () => {
    expect(startsOf(["One.", 40, 100], ["Two", 300, 700], ["more", 300, 684])).toEqual([]);
    expect(startsOf(["One.", 40, 700], ["Two", 300, 700])).toEqual([]);
    expect(startsOf(["One.", 40, 700, { dir: "rtl" }], ["Two", 58, 684])).toEqual([]);
    expect(startsOf(["One.", 40, 700], ["Two", 58, 684, { dir: "rtl" }])).toEqual([]);
  });
});

describe("a gap above a line", () => {
  it("starts a paragraph, also without the end of a sentence", () => {
    expect(
      startsOf(["One", 40, 700], ["More", 40, 684], ["Two", 40, 660], ["More", 40, 644], ["Three", 40, 620]),
    ).toEqual([2, 4]);
  });

  it("does not start one at a lowercase word", () => {
    expect(startsOf(["One", 40, 700], ["More", 40, 684], ["two", 40, 600])).toEqual([]);
  });

  it("starts each of several paragraphs of one line", () => {
    expect(
      startsOf(
        ["One", 40, 700],
        ["More", 40, 684],
        ["More", 40, 668],
        ["More", 40, 652],
        ["More", 40, 636],
        ["Two", 40, 612],
        ["Three", 40, 588],
        ["Four", 40, 564],
      ),
    ).toEqual([5, 6, 7]);
  });

  it("does not start one where lines are a little uneven", () => {
    expect(startsOf(["One", 40, 700], ["More", 40, 684], ["More", 40, 665], ["More", 40, 649])).toEqual([]);
  });

  it("is measured by the size of the letters", () => {
    const big = { height: 24 };
    expect(startsOf(["A Long", 40, 700, big], ["Title", 40, 668, big], ["One", 40, 650])).toEqual([]);
    expect(
      startsOf(
        ["A Long", 40, 700, big],
        ["Title", 40, 668, big],
        ["One", 40, 630],
        ["More", 40, 614],
        ["More", 40, 598],
      ),
    ).toEqual([2]);
  });

  it("is not found in text with wide lines, also beside tight notes", () => {
    const small = { height: 8 };
    expect(
      startsOf(
        ["One", 40, 700],
        ["More", 40, 672],
        ["More", 40, 644],
        ["More", 40, 616],
        ["Note", 40, 580, small],
        ["Note", 40, 570, small],
        ["Note", 40, 560, small],
        ["Note", 40, 550, small],
        ["Note", 40, 540, small],
        ["Note", 40, 530, small],
      ),
    ).toEqual([4]);
  });
});

describe("the place of a line", () => {
  it("comes from its first words and its longest run, not from a raised mark", () => {
    const mark = { hasEOL: false, height: 6 };
    expect(
      startsOf(
        ["One.", 40, 700],
        ["1", 40, 690, mark],
        ["More text", 44, 684],
        ["More.", 40, 668],
        [" ", 40, 652, { hasEOL: false }],
        ["Two", 58, 652],
      ),
    ).toEqual([3]);
  });

  it("is unknown for turned and for vertical text", () => {
    const turned = { transform: [0, 12, -12, 0, 58, 684] };
    expect(startsOf(["One.", 40, 700], ["Two", 58, 684, turned])).toEqual([]);
    const lines = runs(["One.", 40, 700], ["Two", 58, 684]);
    expect(paragraphStarts(pdfLines(lines, (fontName) => fontName === "f1"))).toEqual([]);
    expect(paragraphStarts(pdfLines(lines, () => false))).toEqual([1]);
  });
});

it("writes a blank line before each start and keeps empty lines", () => {
  const lines = pdfLines(runs(["One.", 40, 700], ["", 0, 0], ["Two", 58, 684], ["more", 40, 668]));
  expect(textWithParagraphs(lines)).toBe("One.\n\n\nTwo\nmore\n");
});
