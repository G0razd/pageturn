// @vitest-environment jsdom
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { joinSplitChapters, splitLargeChapters } from "../src/book/splitChapters.ts";
import type { ReflowBook, TocItem } from "../src/book/types.ts";
import { printTypography, type PrintSetup } from "../src/export/printOptions.ts";
import { buildEpub } from "../src/export/epub.ts";
import { bookToMarkdown } from "../src/export/markdown.ts";
import { reflowExportBook } from "../src/export/model.ts";
import { buildPrintDocument, printSections } from "../src/export/printDocument.ts";
import { bookToText } from "../src/export/text.ts";
import { DEFAULT_SETTINGS } from "../src/reader/settings.ts";

const filler = (count: number) => `<p>${"word ".repeat(1_000)}</p>`.repeat(count);

const SETUP: PrintSetup = {
  options: { paper: "a4", margins: "normal", header: true, footer: true, toc: true },
  typography: printTypography(DEFAULT_SETTINGS),
};

const cutBook = (chapters: [title: string, html: string][], toc: TocItem[] = []): ReflowBook =>
  splitLargeChapters({
    kind: "reflow",
    format: "epub",
    title: "Tales",
    author: "",
    css: "",
    chapters: chapters.map(([title, html]) => ({ title, html, text: "" })),
    toc,
    destroy() {},
  });

const LONG =
  `<div id="body" class="text"><h2>The Long One</h2>${filler(3)}` +
  `<h3 id="deep">Deep</h3>${filler(4)}<h3 id="last">Last</h3>${filler(3)}</div>`;

const longBook = () =>
  cutBook(
    [
      [
        "Start",
        '<h2>Start</h2><p><a href="#c1" data-unit="1">long</a><a href="#c2" data-unit="2">end</a></p>',
      ],
      ["The Long One", LONG],
      ["End", '<h2>End</h2><p>Bye <a href="#last" data-unit="1" data-anchor="last">last</a></p>'],
    ],
    [
      { label: "Start", target: { unit: 0 }, children: [] },
      { label: "The Long One", target: { unit: 1 }, children: [] },
      { label: "Deep", target: { unit: 1, anchor: "deep" }, children: [] },
      { label: "Last", target: { unit: 1, anchor: "last" }, children: [] },
      { label: "End", target: { unit: 2 }, children: [] },
    ],
  );

const linksOf = (root: ParentNode) =>
  Array.from(root.querySelectorAll("a"), (link) => [link.textContent, link.getAttribute("href")]);

const count = (text: string, part: string) => text.split(part).length - 1;

describe("joinSplitChapters", () => {
  it("puts the parts back into the wrappers they were cut from", () => {
    const nested = `<div id="a"><section id="b">${filler(5)}</section><p>between</p><section>${filler(5)}</section></div><p>after</p>`;
    const parts = cutBook([["One", nested]]).chapters;
    expect(parts.length).toBeGreaterThan(4);
    expect(joinSplitChapters(parts).chapters.map((chapter) => chapter.html)).toEqual([nested]);
  });

  it("maps every part to its chapter", () => {
    const { chapters } = longBook();
    expect(chapters).toHaveLength(6);
    expect(joinSplitChapters(chapters).chapterOf).toEqual([0, 1, 1, 1, 1, 2]);
  });
});

describe("a chapter the reader cut", () => {
  it("has its title once in text and Markdown, also when a part opens with a heading", () => {
    const untitledInText = cutBook([["Hidden Title", LONG.replace("<h2>The Long One</h2>", "")]]);
    expect(count(bookToText(reflowExportBook(untitledInText)), "Hidden Title")).toBe(1);
    expect(count(bookToMarkdown(reflowExportBook(untitledInText)), "Hidden Title")).toBe(1);
    expect(count(bookToText(reflowExportBook(longBook())), "The Long One")).toBe(1);
    expect(count(bookToMarkdown(reflowExportBook(longBook())), "The Long One")).toBe(1);
  });

  it("is one file in an EPUB, and links keep their place", async () => {
    const files = unzipSync(await buildEpub(reflowExportBook(longBook())));
    expect(Object.keys(files).filter((name) => /chapter-/.test(name))).toEqual([
      "OEBPS/chapter-1.xhtml",
      "OEBPS/chapter-2.xhtml",
      "OEBPS/chapter-3.xhtml",
    ]);
    const read = (name: string) =>
      new DOMParser().parseFromString(
        new TextDecoder().decode(files[`OEBPS/${name}.xhtml`]),
        "application/xhtml+xml",
      );
    expect(linksOf(read("chapter-1"))).toEqual([
      ["long", "chapter-2.xhtml"],
      ["end", "chapter-3.xhtml"],
    ]);
    expect(linksOf(read("chapter-3"))).toEqual([["last", "chapter-2.xhtml#last"]]);
    expect(linksOf(read("nav"))).toEqual([
      ["Start", "chapter-1.xhtml"],
      ["The Long One", "chapter-2.xhtml"],
      ["Deep", "chapter-2.xhtml#deep"],
      ["Last", "chapter-2.xhtml#last"],
      ["End", "chapter-3.xhtml"],
    ]);
  });

  it("leaves the chapters after it their own running head", () => {
    expect(reflowExportBook(longBook()).chapters.map(({ head }) => head)).toEqual([
      "Start",
      "The Long One",
      "End",
    ]);
  });

  it("is one section in print", () => {
    expect(printSections(reflowExportBook(longBook())).map(({ head }) => head)).toEqual([
      "Start",
      "The Long One",
      "End",
    ]);
  });

  it("still breaks at the chapters inside it when one title heads the whole book", () => {
    const chapter = (name: string) => `<h2>${name}</h2>${filler(4)}`;
    const whole = `<div><h1>Tales</h1><h2>by A. Writer</h2>${chapter("I")}${chapter("II")}${chapter("III")}</div>`;
    expect(printSections(reflowExportBook(cutBook([["Tales", whole]]))).map(({ head }) => head)).toEqual([
      "Tales",
      "II",
      "III",
    ]);
  });

  it("does not break at the parts of a chapter in a book with several chapter titles", () => {
    const chapter = `<h1>One</h1>${filler(4)}<h2>Part</h2>${filler(4)}`;
    const book = cutBook([
      ["One", chapter],
      ["Two", "<h1>Two</h1><p>x</p>"],
    ]);
    expect(printSections(reflowExportBook(book)).map(({ head }) => head)).toEqual(["One", "Two"]);
  });
});

describe("links in the print document", () => {
  const printed = (book: ReflowBook) =>
    new DOMParser().parseFromString(
      buildPrintDocument(reflowExportBook(book), SETUP, { contents: "Contents" }),
      "text/html",
    );

  it("open the place of each contents entry and the start of a chapter without an anchor", () => {
    const document = printed(longBook());
    expect(linksOf(document)).toEqual([
      ["Start", "#pt-s0"],
      ["The Long One", "#pt-s1"],
      ["Deep", "#deep"],
      ["Last", "#last"],
      ["End", "#pt-s2"],
      ["long", "#pt-s1"],
      ["end", "#pt-s2"],
      ["last", "#last"],
    ]);
    for (const link of Array.from(document.querySelectorAll("a[href]")))
      expect(document.getElementById(link.getAttribute("href")!.slice(1))).not.toBeNull();
  });

  it("keep an id with a quote inside the link", () => {
    const book = cutBook(
      [["One", "<p id='a\"b'>x</p>"]],
      [{ label: "Odd", target: { unit: 0, anchor: 'a"b' }, children: [] }],
    );
    expect(linksOf(printed(book))).toEqual([["Odd", '#a"b']]);
  });
});
