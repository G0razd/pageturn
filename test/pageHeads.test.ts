import { describe, expect, it } from "vitest";
import { reflowOcrPages } from "../src/book/text.ts";

const page = (...lines: string[]) => `${lines.join("\n")}\n`;

const LINE = "The rain went on and on until the spring of";

describe("running heads of text pages", () => {
  it("takes out heads with a page number and joins the sentence over the page", () => {
    const pages = [
      page("THE BLUE LANTERN 5", "", "It was in the spring of"),
      page("6 TALES OF THE HARBOUR", "", "the year that the lan-"),
      page("THE BLUE LANTERN 7", "", "tern burned in the house"),
      page("8 TALES OF THE HARBOUR", "", "by the sea."),
    ];
    expect(reflowOcrPages(pages)).toBe(
      "It was in the spring of the year that the lantern burned in the house by the sea.",
    );
  });

  it("reads page numbers and heads that the scan got slightly wrong", () => {
    const pages = [
      page("A BLUE LANTERN IO", "", "It was in the spring of"),
      page("A BLUE- LANTERN II", "", "the year that the lamp"),
      page("A BLUE_ LANTERN . I2", "", "burned down."),
    ];
    expect(reflowOcrPages(pages)).toBe("It was in the spring of the year that the lamp burned down.");
  });

  it("takes out heads without a number and keeps the first, which may be the title", () => {
    const pages = [
      page("The Blue Lantern", "", LINE),
      page("The Blue Lantern", "", "the year, and then it"),
      page("The Blue Lantern", "", "stopped."),
    ];
    expect(reflowOcrPages(pages)).toBe(`The Blue Lantern\n\n${LINE} the year, and then it stopped.`);
  });

  it("takes out a head below or above the page number", () => {
    const below = [5, 6, 7].map((number) => page(`${number}`, "THE BLUE LANTERN", "", "and it rained"));
    expect(reflowOcrPages(below)).toBe("THE BLUE LANTERN\n\nand it rained and it rained and it rained");
    const above = [5, 6, 7].map((number) => page("THE BLUE LANTERN", `${number}`, "", "and it rained"));
    expect(reflowOcrPages(above)).toBe("THE BLUE LANTERN 5\n\nand it rained and it rained and it rained");
  });

  it("takes a proven head out where every page starts a new sentence", () => {
    const gap = [page("A picture"), page("Another picture"), page("A third picture")];
    const pages = [
      page("THE BLUE LANTERN 5", "", "It rained."),
      page("THE BLUE LANTERN 6", "", "and it rained."),
      ...gap,
      page("THE BLUE LANTERN 20", "", "It rained."),
      page("THE BLUE LANTERN 21", "", "It stopped."),
    ];
    expect(reflowOcrPages(pages)).not.toContain("LANTERN");
  });

  it("keeps a chapter title that stands once, also above pages that repeat it as their head", () => {
    const pages = [
      page("THE RED SAIL", "", "It was in the spring of"),
      page("THE BLUE LANTERN", "", "It was in the autumn of"),
      page("THE BLUE LANTERN 7", "", "the year that the lamp"),
      page("THE BLUE LANTERN 8", "", "burned down."),
    ];
    expect(reflowOcrPages(pages)).toBe(
      [
        "THE RED SAIL",
        "It was in the spring of",
        "THE BLUE LANTERN",
        "It was in the autumn of the year that the lamp burned down.",
      ].join("\n\n"),
    );
  });

  it("keeps titles that count up with the pages when no sentence runs over them", () => {
    const days = [1, 2, 3].map((day) => page(`Day ${day}`, "", "The rain went on."));
    expect(reflowOcrPages(days).match(/Day \d/g)).toEqual(["Day 1", "Day 2", "Day 3"]);
    const chapters = [1, 2, 3].map((number) => page(`Chapter ${number}`, "", "and the rain went on."));
    expect(reflowOcrPages(chapters).match(/Chapter \d/g)).toEqual(["Chapter 1", "Chapter 2", "Chapter 3"]);
  });

  it("keeps a title whose number does not count on with the pages", () => {
    const pages = [
      page("THE BLUE LANTERN 5", "", "It was in the spring of"),
      page("THE BLUE LANTERN 6", "", "the year."),
      page("THE BLUE LANTERN 2", "", "It was late."),
    ];
    expect(reflowOcrPages(pages).match(/THE BLUE LANTERN \d/g)).toEqual(["THE BLUE LANTERN 2"]);
  });

  it("keeps a line that only two pages repeat without a number", () => {
    const pages = [page("The rain went on", "and on."), page("The rain went on", "and on.")];
    expect(reflowOcrPages(pages).match(/The rain went on/g)).toHaveLength(2);
  });

  it("keeps a line that repeats inside the pages", () => {
    const pages = [1, 2, 3].map((number) => page(`Verse of day ${"abc"[number - 1]}`, "the rain", "and on"));
    expect(reflowOcrPages(pages).match(/the rain/g)).toHaveLength(3);
  });

  it("keeps a break of stars at the top of pages", () => {
    const pages = [1, 2, 3].map(() => page("* * *", "", "and it rained"));
    expect(reflowOcrPages(pages).match(/\* \* \*/g)).toHaveLength(3);
  });

  it("keeps years that stand alone at the top of pages", () => {
    const pages = [
      page("1914", "", "and it rained"),
      page("1914", "", "and it rained"),
      page("1914", "", "on"),
    ];
    expect(reflowOcrPages(pages).match(/1914/g)).toHaveLength(3);
  });

  it("keeps the first line of files that hold a chapter each", () => {
    const chapter = page("The Blue Lantern", "", "and the rain went on. ".repeat(600));
    expect(reflowOcrPages([chapter, chapter, chapter]).match(/The Blue Lantern/g)).toHaveLength(3);
  });
});
