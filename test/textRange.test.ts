// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { decorationRanges } from "../src/reader/decorations.ts";
import { offsetsIn, textRange, textRanges } from "../src/reader/textRange.ts";

const root = () => {
  const div = document.createElement("div");
  div.innerHTML = "<p>Down the <em>Rabbit</em>-Hole</p><p>Alice</p>";
  return div;
};

describe("textRange", () => {
  it("spans text nodes across elements", () => {
    const element = root();
    const text = element.textContent!;
    const start = text.indexOf("the Rabbit-Hole");
    const range = textRange(element, start, start + "the Rabbit-Hole".length)!;
    expect(range.toString()).toBe("the Rabbit-Hole");
  });

  it("finds text in a later paragraph", () => {
    const element = root();
    const start = element.textContent!.indexOf("Alice");
    expect(textRange(element, start, start + 5)!.toString()).toBe("Alice");
  });

  it("returns null past the end", () => {
    expect(textRange(root(), 100, 105)).toBeNull();
  });

  it("starts in the text it covers, not at the end of the text before", () => {
    const range = textRange(root(), 9, 15)!;
    expect(range.startContainer.nodeValue).toBe("Rabbit");
    expect(range.toString()).toBe("Rabbit");
  });

  it("returns null when only the end is past the text", () => {
    expect(textRange(root(), 20, 26)).toBeNull();
    expect(textRange(root(), 20, 25)!.toString()).toBe("Alice");
  });
});

describe("textRange in a PDF text layer", () => {
  const layer = (className: string) => {
    const div = document.createElement("div");
    div.className = className;
    div.innerHTML = "<span>Down the</span><br><span>Rabbit</span><br><span>Hole</span>";
    return div;
  };

  it("counts each line break as the newline the page text has there", () => {
    const page = "Down the\nRabbit\nHole";
    expect(page.indexOf("Hole")).toBe(16);
    expect(textRange(layer("textLayer"), 16, 20)!.toString()).toBe("Hole");
    expect(textRange(layer("textLayer"), 5, 15)!.toString()).toBe("theRabbit");
  });

  it("accepts a span that starts or ends on a line break", () => {
    expect(textRange(layer("textLayer"), 8, 16)!.toString()).toBe("Rabbit");
  });

  it("does not count line breaks in a book chapter", () => {
    expect(textRange(layer("book-content"), 14, 18)!.toString()).toBe("Hole");
  });
});

describe("textRanges", () => {
  it("finds several spans, also overlapping ones, and skips those past the end", () => {
    const spans = [
      { start: 20, end: 25 },
      { start: 5, end: 15 },
      { start: 9, end: 20 },
      { start: 90, end: 95 },
    ];
    expect(textRanges(root(), spans).map(String)).toEqual(["Alice", "the Rabbit", "Rabbit-Hole"]);
  });
});

describe("offsetsIn", () => {
  it("gives a selection the offsets that find it again", () => {
    const element = root();
    const range = document.createRange();
    range.setStart(element.querySelector("em")!.firstChild!, 2);
    range.setEnd(element.querySelectorAll("p")[1]!.firstChild!, 3);
    expect(offsetsIn(element, range)).toEqual({ start: 11, end: 23 });
    expect(textRange(element, 11, 23)!.toString()).toBe("bbit-HoleAli");
  });

  it("refuses a range outside the chapter and an empty one", () => {
    const element = root();
    const outside = document.createRange();
    outside.selectNodeContents(root());
    expect(offsetsIn(element, outside)).toBeNull();
    const empty = document.createRange();
    empty.setStart(element, 0);
    expect(offsetsIn(element, empty)).toBeNull();
  });
});

describe("decorationRanges", () => {
  it("marks a span on every page that holds its chapter", () => {
    const pages = [root(), root()];
    const spans = [
      { unit: 3, start: 0, end: 4 },
      { unit: 5, start: 0, end: 4 },
    ];
    const ranges = decorationRanges(spans, (unit) => (unit === 3 ? pages : []));
    expect(ranges.map(String)).toEqual(["Down", "Down"]);
    expect(ranges.map((range) => pages.findIndex((page) => page.contains(range.startContainer)))).toEqual([
      0, 1,
    ]);
  });
});
