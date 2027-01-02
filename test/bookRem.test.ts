// @vitest-environment jsdom
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { inBookRem, inlineBookRem, plainRem, sizesTextInRem } from "../src/book/bookRem.ts";
import { buildEpub } from "../src/export/epub.ts";
import { buildHtmlDocument } from "../src/export/html.ts";
import type { ExportBook } from "../src/export/model.ts";

const SIZE = "calc(var(--pt-font-size, 1rem) * 0.5)";

describe("inBookRem", () => {
  it("rewrites every rem length, also a negative one and one inside calc", () => {
    expect(inBookRem("margin: 1rem -1rem", 0.5)).toBe(
      `margin: ${SIZE} calc(var(--pt-font-size, 1rem) * -0.5)`,
    );
    expect(inBookRem("width: calc(100% - 1rem)", 0.5)).toBe(`width: calc(100% - ${SIZE})`);
    expect(inBookRem("text-indent: .5rem", 1)).toBe(`text-indent: ${SIZE}`);
  });

  it("leaves names, texts, addresses and other units alone", () => {
    for (const style of [
      "font-size: 1.6em; margin: 2px",
      'content: "1rem"',
      "background-image: url(1rem.png)",
      "animation-name: a1rem",
      "width: var(--w-1rem)",
    ])
      expect(inBookRem(style, 0.5)).toBe(style);
  });
});

describe("inlineBookRem", () => {
  it("returns markup without rem unchanged", () => {
    const html = "<p style='margin:0'>1rem</p>";
    expect(inlineBookRem(html, 0.5)).toBe(html);
  });
});

describe("sizesTextInRem", () => {
  it("looks at the text size only", () => {
    expect(sizesTextInRem("p { font-size: 1.6rem }")).toBe(true);
    expect(sizesTextInRem("p { font: italic 1.6rem/1.2 serif }")).toBe(true);
    expect(sizesTextInRem("p { font-size: 1em; margin: 1rem }")).toBe(false);
  });
});

describe("an exported book", () => {
  const book: ExportBook = {
    title: "Lantern",
    author: "",
    css: `.book-content p { margin: ${SIZE}; }`,
    chapters: [{ title: "One", html: `<p style="font-size: ${SIZE}">One.</p>` }],
    toc: [],
  };

  it("has plain rem sizes as an EPUB, for readers that know no variables", async () => {
    const files = unzipSync(await buildEpub(book));
    expect(strFromU8(files["OEBPS/style.css"]!)).toContain("margin: 0.5rem");
    const chapter = Object.keys(files).find((name) => strFromU8(files[name]!).includes("One.</p>"))!;
    expect(strFromU8(files[chapter]!)).toContain('style="font-size: 0.5rem"');
    expect(plainRem(SIZE)).toBe("0.5rem");
  });

  it("counts them from the text size of the HTML page", async () => {
    expect(await buildHtmlDocument(book)).toContain("--pt-font-size: 1.1rem; font: var(--pt-font-size)/1.6");
  });
});
