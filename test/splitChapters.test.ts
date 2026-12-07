// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { splitHtml, splitLargeChapters } from "../src/book/splitChapters.ts";
import type { ReflowBook } from "../src/book/types.ts";

const paragraphs = (from: number, to: number, id?: string) =>
  Array.from({ length: to - from }, (_, index) => {
    const n = from + index;
    return `<p${id && n === from ? ` id="${id}"` : ""}>Paragraph ${String(n).padStart(3, "0")} xxxxxxxxxx</p>`;
  }).join("");

const book = (chapters: string[]): ReflowBook => ({
  kind: "reflow",
  format: "mobi",
  title: "T",
  author: "A",
  css: "",
  chapters: chapters.map((html, index) => ({ html, text: "", title: `Ch ${index}` })),
  toc: [
    { label: "One", target: { unit: 0 }, children: [] },
    { label: "Deep", target: { unit: 1, anchor: "c1-late" }, children: [] },
    { label: "Two", target: { unit: 2 }, children: [] },
  ],
  destroy: () => undefined,
});

describe("splitHtml", () => {
  it("cuts between top-level blocks near the part size", () => {
    const parts = splitHtml(paragraphs(0, 10), 120);
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe(
      "<p>Paragraph 000 xxxxxxxxxx</p><p>Paragraph 001 xxxxxxxxxx</p><p>Paragraph 002 xxxxxxxxxx</p>",
    );
    expect(parts[3]).toBe("<p>Paragraph 009 xxxxxxxxxx</p>");
  });

  it("descends into a wrapper div and keeps its id on the first part only", () => {
    const parts = splitHtml(`<div id="w" class="body">${paragraphs(0, 4)}</div>`, 120);
    expect(parts).toHaveLength(2);
    expect(parts[0]!.startsWith('<div id="w" class="body"><p>Paragraph 000')).toBe(true);
    expect(parts[1]!.startsWith('<div class="body"><p>Paragraph 003')).toBe(true);
  });
});

describe("splitLargeChapters", () => {
  it("leaves a book with small chapters untouched", () => {
    const small = book(["<p>a</p>", "<p>b</p>", "<p>c</p>"]);
    expect(splitLargeChapters(small, 1000, 500)).toBe(small);
  });

  it("splits only the big chapter and moves later units and anchors", () => {
    const big = `${paragraphs(0, 20)}${paragraphs(20, 40, "c1-late")}`;
    const linked =
      '<p><a href="#c1-late" data-unit="1" data-anchor="c1-late">x</a><a href="#c2" data-unit="2">y</a></p>';
    const result = splitLargeChapters(book([linked, big, "<p>end</p>"]), 1000, 400);
    expect(result.chapters).toHaveLength(6);
    expect(result.chapters[1]!.title).toBe("Ch 1");
    expect(result.chapters[1]!.text.startsWith("Paragraph 000")).toBe(true);
    expect(result.toc.map((item) => item.target)).toEqual([
      { unit: 0 },
      { unit: 2, anchor: "c1-late" },
      { unit: 5 },
    ]);
    expect(result.chapters[0]!.html).toBe(
      '<p><a href="#c1-late" data-unit="2" data-anchor="c1-late">x</a><a href="#c5" data-unit="5">y</a></p>',
    );
  });
});
