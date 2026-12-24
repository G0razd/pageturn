import { describe, expect, it } from "vitest";
import { headOnPage, pageHead, runningHeads } from "../src/book/runningHeads.ts";

describe("runningHeads", () => {
  it("uses the first table-of-contents entry of each chapter", () => {
    const heads = runningHeads({
      title: "Alice",
      chapters: [{ title: "Section 1" }, { title: "Down the Rabbit-Hole" }, { title: "Section 3" }],
      toc: [
        { label: "Chapter I", target: { unit: 1, anchor: "a" }, children: [] },
        { label: "Later", target: { unit: 1, anchor: "b" }, children: [] },
      ],
    });
    expect(heads).toEqual(["Alice", "Chapter I", "Chapter I"]);
  });

  it("falls back to the chapter heading", () => {
    expect(runningHeads({ title: "B", chapters: [{ title: "Preface" }], toc: [] })).toEqual(["Preface"]);
  });

  it("ignores generated section labels in the table of contents", () => {
    const heads = runningHeads({
      title: "Komu zvoní hrana",
      chapters: [{ title: "Section 1" }, { title: "Section 2" }],
      toc: [
        { label: "Section 1", target: { unit: 0 }, children: [] },
        { label: "Section 2", target: { unit: 1 }, children: [] },
      ],
    });
    expect(heads).toEqual(["Komu zvoní hrana", "Komu zvoní hrana"]);
  });

  it("never uses the Gutenberg wrapper or licence title", () => {
    const wrapper = "The Project Gutenberg eBook of The Great Gatsby";
    const licence = "THE FULL PROJECT GUTENBERG™ LICENSE";
    const heads = runningHeads({
      title: "The Great Gatsby",
      chapters: [
        { title: wrapper },
        { title: wrapper },
        { title: wrapper, continued: true },
        { title: licence },
        { title: "Section 5" },
      ],
      toc: [
        { label: wrapper, target: { unit: 1 }, children: [] },
        { label: "I", target: { unit: 1, anchor: "one" }, children: [] },
        { label: licence, target: { unit: 3 }, children: [] },
      ],
    });
    expect(heads).toEqual(["The Great Gatsby", "I", "I", "The Great Gatsby", "The Great Gatsby"]);
  });

  it("keeps the chapter through a cut part whose file title is an older chapter", () => {
    const heads = runningHeads({
      title: "Pride and Prejudice",
      chapters: [{ title: "CHAPTER I" }, { title: "CHAPTER I" }, { title: "CHAPTER I", continued: true }],
      toc: [{ label: "CHAPTER II", target: { unit: 1 }, children: [] }],
    });
    expect(heads).toEqual(["CHAPTER I", "CHAPTER II", "CHAPTER II"]);
  });
});

describe("headOnPage", () => {
  const source = {
    title: "The Great Gatsby",
    fallback: ["The Great Gatsby", "Contents", "IX", "Nothing"],
    headings: [
      [
        [0, "The Project Gutenberg eBook of The Great Gatsby"],
        [2, "I"],
        [2, "The party"],
        [5, "II"],
      ],
      [],
      [[1, "III"]],
      [],
    ] as [number, string][][],
    continued: [false, true, true, false],
  };

  it("takes the last heading on or before the page", () => {
    expect(headOnPage(source, 0, 2)).toBe("The party");
    expect(headOnPage(source, 0, 4)).toBe("The party");
    expect(headOnPage(source, 0, 5)).toBe("II");
  });

  it("shows the book title under the Gutenberg wrapper heading", () => {
    expect(headOnPage(source, 0, 1)).toBe("The Great Gatsby");
  });

  it("carries the heading of the parts before into a cut part", () => {
    expect(headOnPage(source, 1, 0)).toBe("II");
    expect(headOnPage(source, 2, 0)).toBe("II");
    expect(headOnPage(source, 2, 1)).toBe("III");
  });

  it("falls back to the chapter title of the unit", () => {
    expect(headOnPage(source, 3, 0)).toBe("Nothing");
  });
});

describe("pageHead", () => {
  const place = { title: "Emma", author: "Jane Austen", chapter: "Chapter I", spread: true, left: false };

  it("puts the book title on the left and the chapter on the right", () => {
    expect(pageHead({ ...place, left: true })).toBe("Emma");
    expect(pageHead(place)).toBe("Chapter I");
  });

  it("puts the author on the right when there is no chapter", () => {
    expect(pageHead({ ...place, chapter: "Emma" })).toBe("Jane Austen");
    expect(pageHead({ ...place, chapter: "Emma", author: "" })).toBe("Emma");
  });

  it("shows the chapter on every single page", () => {
    expect(pageHead({ ...place, spread: false, left: true })).toBe("Chapter I");
  });
});
