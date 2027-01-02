// @vitest-environment jsdom
import type { FoliateBook } from "foliate-js/mobi.js";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { reflowBook } from "../src/book/foliate.ts";
import { RootStyles, rootMatch } from "../src/book/rootReach.ts";
import { splitLargeChapters } from "../src/book/splitChapters.ts";
import type { ReflowBook } from "../src/book/types.ts";
import { reflowExportBook } from "../src/export/model.ts";
import { buildPrintDocument } from "../src/export/printDocument.ts";

class ParsedSheet {
  cssRules: CSSRuleList | null = null;
  replaceSync(css: string) {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    this.cssRules = style.sheet!.cssRules;
    style.remove();
  }
}

beforeAll(() => {
  vi.stubGlobal("CSSStyleSheet", ParsedSheet);
  vi.stubGlobal("CSSFontFaceRule", class {});
});

interface Page {
  body: string;
  style?: string;
  linked?: boolean;
  bodyClass?: string;
  dir?: string;
}

const dataUrl = (text: string) => URL.createObjectURL(new Blob([text]));

async function open(shared: string, pages: Page[]): Promise<ReflowBook> {
  const sheet = dataUrl(shared);
  const markup = pages.map(
    ({ body, style, linked, bodyClass, dir }) =>
      `<html><head><title>x</title>${linked ? `<link rel="stylesheet" href="${sheet}"/>` : ""}${style ? `<style>${style}</style>` : ""}</head><body${bodyClass ? ` class="${bodyClass}"` : ""}${dir ? ` dir="${dir}"` : ""}>${body}</body></html>`,
  );
  return reflowBook(
    {
      sections: markup.map((text) => ({ load: async () => dataUrl(text) })),
      metadata: { title: "Lantern Tales" },
      isExternal: () => false,
      resolveHref: async () => null,
      getCover: async () => undefined,
      destroy: () => {},
    } as unknown as FoliateBook,
    "epub",
  );
}

const TITLE: Page = { body: "<p>Lantern Tales</p>", style: "body { text-align: center; margin: 0 }" };
const ONE: Page = { body: "<p>One.</p>", linked: true, bodyClass: "calibre" };
const TWO: Page = { body: "<p>Two.</p>", linked: true, bodyClass: "calibre" };

const CALIBRE = `.calibre { display: block; font-family: Garamond; line-height: 1.2; font-size: 1.25em; margin: 0 5pt; font-style: italic; color: navy; background-color: ivory }
.first { text-indent: 0 }`;

const rulesFor = (css: string, selector: string) =>
  css
    .split("\n")
    .filter((rule) => rule.slice(0, rule.indexOf(" {")) === selector)
    .join("\n");

describe("a style on the class of the body", () => {
  it("is the page style, without what would move or resize the page", async () => {
    const book = await open(CALIBRE, [ONE, TWO]);
    expect(rulesFor(book.css, ".book-content")).toBe(".book-content { font-style: italic; }");
    expect(rulesFor(book.css, ".book-content .first")).toContain("text-indent: 0");
  });

  it("gives the book its font, line height, colours and text size", async () => {
    const book = await open(CALIBRE, [ONE, TWO]);
    expect(book.fontCss).toBe(".book-content .calibre, .book-content { font-family: Garamond; }");
    expect(book.lineCss).toBe(".book-content .calibre, .book-content { line-height: 1.2; }");
    expect(book.colorCss).toContain(":is(.pt-book-area, .pt-scroll) { --paper: ivory; --ink: navy; }");
    expect(book.textScale).toBe(1.25);
  });

  it("stays an ordinary class when no body has it", async () => {
    const book = await open(".calibre { font-style: italic }", [
      { ...ONE, body: '<p class="calibre">One.</p>', bodyClass: undefined },
    ]);
    expect(book.css).toBe(".book-content .calibre { font-style: italic; }");
  });

  it("stays with the one page whose body has it", async () => {
    const book = await open("body.cover { text-align: center }", [{ ...ONE, bodyClass: "cover" }, ONE, TWO]);
    expect(book.css).toBe(".book-content .pt-own-0 { text-align: center; }");
  });
});

describe("the body style of one title page", () => {
  it("stays with that page", async () => {
    const book = await open(CALIBRE, [TITLE, ONE, TWO]);
    expect(rulesFor(book.css, ".book-content .pt-own-0")).toBe(
      ".book-content .pt-own-0 { text-align: center; }",
    );
    expect(rulesFor(book.css, ".book-content")).toBe(".book-content { font-style: italic; }");
    expect(book.chapters.map((chapter) => chapter.html)).toEqual([
      '<article class="pt-own-0"><p>Lantern Tales</p></article>',
      "<p>One.</p>",
      "<p>Two.</p>",
    ]);
    expect(book.chapters[0]!.text).toBe("Lantern Tales");
  });

  it("keeps its direction, colours, font and line height there", async () => {
    const style =
      "body { direction: rtl; color: white; background-color: black; font-family: Lamp; line-height: 3 }";
    const book = await open("", [{ ...TITLE, style }, ONE, TWO]);
    expect(book.css).toBe(".book-content .pt-own-0 { direction: rtl; }");
    expect(book.colorCss).toBe(".book-content .pt-own-0 { color: white; background-color: black; }");
    expect(book.fontCss).toBe(".book-content .pt-own-0 { font-family: Lamp; }");
    expect(book.lineCss).toBe(".book-content .pt-own-0 { line-height: 3; }");
  });

  it("does not resize the book's text", async () => {
    const book = await open("", [{ ...TITLE, style: "body { font-size: 2em }" }, ONE, TWO]);
    expect(book.textScale).toBe(1);
    expect(book.chapters[0]!.html).toBe("<p>Lantern Tales</p>");
  });

  it("stays with that page in print", async () => {
    const book = await open(CALIBRE, [TITLE, ONE, TWO]);
    const typography = {
      font: "serif",
      lineHeight: 1.5,
      paragraphSpacing: 0,
      justify: true,
      hyphenate: false,
    };
    const html = buildPrintDocument(
      reflowExportBook(book),
      {
        options: { paper: "a4", margins: "normal", header: false, footer: false, toc: false },
        typography,
      } as Parameters<typeof buildPrintDocument>[1],
      { contents: "Contents" },
    );
    expect(html).toContain('<article class="pt-own-0"><p>Lantern Tales</p></article>');
    expect(html).not.toContain('<article class="pt-own-1">');
    expect(html).not.toMatch(/\.book-content \{ text-align: center/);
  });

  it("stays on every part of a page that is cut", async () => {
    const book = await open("", [{ ...TITLE, body: "<p>Long.</p>".repeat(20) }, ONE, TWO]);
    const { chapters } = splitLargeChapters(book, 100, 60);
    const own = chapters.filter((chapter) => chapter.html.startsWith('<article class="pt-own-0">'));
    expect(own).toHaveLength(chapters.length - 2);
    expect(own.length).toBeGreaterThan(1);
  });
});

describe("a direction on the body", () => {
  it("runs that chapter from the right in the reader, print and exports", async () => {
    const book = await open("", [{ ...ONE, dir: "rtl" }, TWO]);
    expect(book.chapters.map((chapter) => chapter.html)).toEqual([
      '<div dir="rtl"><p>One.</p></div>',
      "<p>Two.</p>",
    ]);
    expect(reflowExportBook(book).chapters[0]!.html).toBe('<div dir="rtl"><p>One.</p></div>');
  });

  it("stays on every part of a chapter that is cut", async () => {
    const book = await open("", [{ body: "<p>Long.</p>".repeat(20), dir: "rtl" }]);
    const { chapters } = splitLargeChapters(book, 100, 60);
    expect(chapters.length).toBeGreaterThan(1);
    expect(chapters.filter((chapter) => !chapter.html.startsWith('<div dir="rtl">'))).toEqual([]);
  });
});

describe("a body style in a sheet most pages use", () => {
  it("applies to every chapter", async () => {
    const book = await open("body { text-align: justify }", [TITLE, ONE, TWO]);
    expect(rulesFor(book.css, ".book-content")).toBe(".book-content { text-align: justify; }");
  });

  it("applies when the pages repeat it in their own style", async () => {
    const book = await open("", [TITLE, { ...TITLE, body: "<p>One.</p>" }]);
    expect(book.css).toBe(".book-content { text-align: center; }");
  });

  it("needs more than half of the pages", () => {
    const doc = () => new DOMParser().parseFromString("<p>x</p>", "text/html");
    const roots = new RootStyles([doc(), doc(), doc(), doc()]);
    expect(roots.reach(["body"], [0, 1])).toEqual({ whole: false, units: [0, 1] });
    expect(roots.reach(["body"], [0, 1, 2])).toEqual({ whole: true, units: [] });
    expect(roots.reach(["p"], [0, 1, 2])).toEqual({ whole: false, units: [] });
  });
});

describe("a book that counts its sizes in rem", () => {
  const RULES = `html { font-size: 62.5% } p { font-size: 1.6rem; margin: 2rem 0; line-height: 2.4rem }
@media (min-width: 40rem) { h1 { font-size: 3rem } }`;

  it("counts them from the html size and the text size of the reader", async () => {
    const book = await open(RULES, [ONE]);
    expect(rulesFor(book.css, ".book-content p")).toBe(
      ".book-content p { font-size: calc(var(--pt-font-size, 1rem) * 1); margin: calc(var(--pt-font-size, 1rem) * 1.25) 0; }",
    );
    expect(book.css).toContain("@media (min-width: 40rem) {");
    expect(book.css).toContain(".book-content h1 { font-size: calc(var(--pt-font-size, 1rem) * 1.875); }");
    expect(book.lineCss).toBe(".book-content p { line-height: calc(var(--pt-font-size, 1rem) * 1.5); }");
    expect(book.textScale).toBe(1);
  });

  it("does the same for a size an element sets itself", async () => {
    const book = await open("html { font-size: 62.5% }", [
      { ...ONE, body: '<p style="font-size: 1.6rem">One.</p>' },
    ]);
    expect(book.chapters[0]!.html).toBe('<p style="font-size: calc(var(--pt-font-size, 1rem) * 1)">One.</p>');
    expect(book.textScale).toBe(1);
  });
});

describe("rootMatch", () => {
  const doc = new DOMParser().parseFromString(
    '<html xmlns="http://www.w3.org/1999/xhtml" class="page"><body class="calibre wide"><p class="calibre">x</p></body></html>',
    "application/xhtml+xml",
  );

  it.each([
    ["body", "body"],
    ["BODY.calibre", "body"],
    [":root", "html"],
    [".calibre", "body"],
    [".calibre.wide", "body"],
    ["html .calibre", "body"],
    [".page", "html"],
    ["body.other", null],
    [".other", null],
    ["body .calibre", null],
    ["p.calibre", null],
    [".calibre p", null],
    [".calibre:first-child", null],
    ["*", null],
    ["body::before", null],
  ])("%s is %s", (selector, root) => {
    expect(rootMatch(selector, doc)).toBe(root);
  });
});
