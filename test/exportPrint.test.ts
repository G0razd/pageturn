// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { openComic } from "../src/book/comic.ts";
import type { ReflowBook } from "../src/book/types.ts";
import { reflowExportBook, type ExportBook } from "../src/export/model.ts";
import {
  bookHead,
  buildPagesDocument,
  buildPrintDocument,
  cssString,
  printPageCss,
  printSections,
  printTocLines,
  shortHead,
} from "../src/export/printDocument.ts";
import {
  defaultPaper,
  pageGeometry,
  parsePrintOptions,
  printTypography,
  type PrintOptions,
  type PrintSetup,
} from "../src/export/printOptions.ts";
import { buildPreviewDocument, previewSectionIndex, previewSize } from "../src/export/printPreview.ts";
import { createPrintFrame } from "../src/export/print.ts";
import { DEFAULT_SETTINGS } from "../src/reader/settings.ts";

const OPTIONS: PrintOptions = { paper: "a4", margins: "normal", header: true, footer: true, toc: true };
const SETUP: PrintSetup = { options: OPTIONS, typography: printTypography(DEFAULT_SETTINGS) };
const LONG = "word ".repeat(120);

const book: ExportBook = {
  title: "Alice: A Tale",
  author: "Lewis",
  language: "en",
  css: ".book-content .x { color: red }",
  toc: [{ label: "Rabbit", chapter: 1, children: [] }],
  chapters: [
    { title: "Front", head: "Front", html: "<p>Before</p>" },
    {
      title: "Body",
      head: "From toc",
      html: `<div class="wrap"><p>${LONG}</p><div class="chapter"><h2>CHAPTER I</h2><p>${LONG}</p></div><div class="chapter"><h2>CHAPTER II</h2><p>Two</p></div></div>`,
    },
  ],
};

describe("cssString", () => {
  it("escapes quotes, backslashes and markup", () => {
    expect(cssString('Say "hi" \\ </style>')).toBe('"Say \\"hi\\" \\\\ \\3c /style\\3e "');
  });

  it("collapses whitespace and escapes control characters", () => {
    expect(cssString("  a\n\tb\u0001c ")).toBe('"a b\\1 c"');
  });
});

describe("heads", () => {
  it("shortens long heads with an ellipsis", () => {
    expect(shortHead("x".repeat(70))).toBe(`${"x".repeat(59)}…`);
    expect(shortHead("Short")).toBe("Short");
  });

  it("drops a subtitle from the book title", () => {
    expect(bookHead("Alice / Illustrated by Rackham")).toBe("Alice");
    expect(bookHead("Dune: Messiah")).toBe("Dune");
  });
});

describe("printSections", () => {
  it("splits a unit at its chapters and keeps the wrapper", () => {
    const sections = printSections(book);
    expect(sections.map((section) => [section.chapter, section.head])).toEqual([
      [0, "Front"],
      [1, "From toc"],
      [1, "CHAPTER I"],
      [1, "CHAPTER II"],
    ]);
    expect(sections[2]!.html.startsWith('<div class="wrap"><div class="chapter"><h2>CHAPTER I</h2>')).toBe(
      true,
    );
  });

  it("splits only at the top heading level", () => {
    const nested: ExportBook = {
      ...book,
      chapters: [{ title: "One", html: `<h1>One</h1><p>${LONG}</p><h2>Part</h2><p>${LONG}</p>` }],
    };
    expect(printSections(nested).map((section) => section.head)).toEqual(["One"]);
  });

  it("does not split before the first content", () => {
    const leading: ExportBook = {
      ...book,
      chapters: [{ title: "T", html: '<a id="x"></a><h2>Start</h2><p>a</p>' }],
    };
    expect(printSections(leading)).toHaveLength(1);
  });
});

describe("printPageCss", () => {
  const geometry = pageGeometry(OPTIONS);

  it("names a page per section with its head on right pages", () => {
    const css = printPageCss(OPTIONS, geometry, "Book", ["One", 'Two "2"'], "serif");
    expect(css).toContain("@page { size: 210mm 297mm; margin: 24mm 20mm 24mm 24mm; }");
    expect(css).toContain("@page :left { margin-left: 20mm; margin-right: 24mm; }");
    expect(css).toContain('@page :left { @top-left { content: "Book"; } }');
    expect(css).toContain('@page pt-s1:right { @top-right { content: "Two \\"2\\""; } }');
    expect(css).toContain("content: counter(page)");
  });

  it("leaves out the header and footer when they are off", () => {
    const css = printPageCss(
      { ...OPTIONS, header: false, footer: false },
      geometry,
      "Book",
      ["One"],
      "serif",
    );
    expect(css).not.toContain('@top-right { content: "');
    expect(css).not.toContain("counter(page)");
  });

  it("keeps margin boxes off the cover and front pages", () => {
    const css = printPageCss(OPTIONS, geometry, "Book", [], "serif");
    expect(css).toContain("@page pt-cover { margin: 0; @top-left { content: none; }");
    expect(css).toContain("@page pt-front { @top-left { content: none; }");
  });
});

describe("printTocLines", () => {
  const section = (chapter: number, head: string, titled = true) => ({ chapter, head, titled, html: "" });

  it("lists the chapters the print splits at, without the contents itself or repeats", () => {
    const sections = [
      section(0, "Book", false),
      section(1, "Contents"),
      section(2, "CHAPTER I"),
      section(2, "CHAPTER I"),
      section(3, "CHAPTER II"),
    ];
    expect(printTocLines(book, sections, "Obsah")).toEqual([
      { label: "CHAPTER I", href: "#pt-s2", children: [] },
      { label: "CHAPTER II", href: "#pt-s4", children: [] },
    ]);
  });

  it("keeps the book toc when the split finds no more entries", () => {
    const toc = {
      ...book,
      chapters: [...book.chapters, { title: "Pool", html: "<p>Pool</p>" }],
      toc: [
        { label: "Table of Contents", chapter: 0, children: [] },
        { label: "Rabbit hole", chapter: 1, children: [] },
        { label: "Pool", chapter: 2, children: [] },
      ],
    };
    const sections = [section(0, "x", false), section(1, "One"), section(2, "Two")];
    expect(printTocLines(toc, sections, "Contents")).toEqual([
      { label: "Rabbit hole", href: "#pt-s1", children: [] },
      { label: "Pool", href: "#pt-s2", children: [] },
    ]);
  });
});

describe("flow", () => {
  it("lets tables break across pages and drops long runs of line breaks", () => {
    const css = buildPrintDocument(book, SETUP, { contents: "Contents" });
    expect(css).toContain(".book-content figure { break-inside: avoid; }");
    expect(css).not.toContain("table { break-inside: avoid");
    expect(css).toContain(".book-content br + br + br { display: none; }");
  });

  it("fills the cover page with the image", () => {
    const html = buildPrintDocument({ ...book, coverUrl: "blob:c" }, SETUP, { contents: "Contents" });
    expect(html).toContain(
      ".pt-print-cover img { display: block; width: 100%; height: 100%; object-fit: contain;",
    );
  });
});

describe("print options", () => {
  it("defaults to Letter only in Letter regions", () => {
    expect(defaultPaper(["en-US"])).toBe("letter");
    expect(defaultPaper(["es-MX", "en"])).toBe("letter");
    expect(defaultPaper(["en-GB"])).toBe("a4");
    expect(defaultPaper(["cs"])).toBe("a4");
    expect(defaultPaper([])).toBe("a4");
  });

  it("uses book margins with a wider inner side and smaller type on small paper", () => {
    expect(pageGeometry({ paper: "a5", margins: "normal" })).toEqual({
      width: 148,
      height: 210,
      top: 22,
      inner: 22,
      outer: 18,
      bottom: 22,
      fontSize: 10,
    });
    expect(pageGeometry({ paper: "letter", margins: "narrow" })).toMatchObject({ inner: 17, outer: 14 });
  });

  it("keeps valid stored values and drops the rest", () => {
    expect(parsePrintOptions({ paper: "6x9", margins: "huge", header: false, toc: "yes" }, OPTIONS)).toEqual({
      ...OPTIONS,
      paper: "6x9",
      header: false,
    });
    expect(parsePrintOptions(null, OPTIONS)).toEqual(OPTIONS);
  });

  it("clamps the reader line height for print", () => {
    expect(printTypography({ ...DEFAULT_SETTINGS, layout: "custom", lineHeight: 2.4 }).lineHeight).toBe(1.8);
    expect(printTypography({ ...DEFAULT_SETTINGS, layout: "original", lineHeight: 2.4 })).toMatchObject({
      lineHeight: 1.6,
      justify: true,
    });
  });
});

describe("buildPrintDocument", () => {
  it("adds the title page, a contents page and one named page per section", () => {
    const html = buildPrintDocument(book, SETUP, { contents: "Contents" });
    expect(html).toContain('<html lang="en">');
    expect(html).toContain(
      '<div class="pt-print-front pt-print-titlepage"><h1>Alice: A Tale</h1><p>Lewis</p></div>',
    );
    expect(html).toContain(
      '<h2>Contents</h2><ol><li><a href="#pt-s2">CHAPTER I</a></li><li><a href="#pt-s3">CHAPTER II</a></li></ol>',
    );
    expect(html).toContain('<section class="pt-print-section" id="pt-s2" style="page: pt-s2">');
    expect(html).toContain('@page :left { @top-left { content: "Alice"; } }');
  });

  it("puts the cover image on its own page and skips the contents when off", () => {
    const html = buildPrintDocument(
      { ...book, coverUrl: "blob:cover" },
      { ...SETUP, options: { ...OPTIONS, toc: false } },
      { contents: "Contents" },
    );
    expect(html).toContain('<div class="pt-print-cover"><img alt="" src="blob:cover"></div>');
    expect(html).not.toContain("<nav");
  });

  it("prints rendered pages on the chosen paper", () => {
    const html = buildPagesDocument("Scan <1>", ["data:a"], { ...OPTIONS, paper: "a5" });
    expect(html).toContain("@page { size: 148mm 210mm; margin: 0; }");
    expect(html).toContain('<img alt="" src="data:a">');
    expect(html).toContain("<title>Scan &lt;1&gt;</title>");
  });

  it.each([undefined, "", " ", "und", "und-Latn"])("claims no language when it is %j", (language) => {
    const html = buildPrintDocument({ ...book, language }, SETUP, { contents: "Contents" });
    expect(html).toContain("<!DOCTYPE html>\n<html>\n");
    expect(html).toContain("hyphens: manual; -webkit-hyphens: manual; overflow-wrap");
    expect(html).not.toContain("hyphens: auto");
  });

  it("hyphenates in the language the book names", () => {
    const html = buildPrintDocument({ ...book, language: "cs" }, SETUP, { contents: "Contents" });
    expect(html).toContain('<html lang="cs">');
    expect(html).toContain("hyphens: auto; -webkit-hyphens: auto; overflow-wrap");
  });
});

describe("preview", () => {
  it("sizes three pages side by side", () => {
    expect(previewSize(pageGeometry(OPTIONS))).toEqual({ width: 2457, height: 1153 });
  });

  it("previews the first section with enough text", () => {
    expect(previewSectionIndex(printSections(book))).toBe(1);
    expect(previewSectionIndex([{ chapter: 0, head: "a", titled: false, html: "<p>short</p>" }])).toBe(0);
  });

  it("shows the book title on the left page and the chapter on the right", () => {
    const html = buildPreviewDocument(book, SETUP);
    expect(html).toContain('<div class="pv-head right">From toc</div>');
    expect(html).toContain('<div class="pv-head">Alice</div>');
    expect(html).toContain('<div class="pv-foot">4</div>');
  });
});

describe("comics", () => {
  const openPages = async () => {
    let count = 0;
    vi.stubGlobal("URL", { createObjectURL: () => `blob:page-${++count}`, revokeObjectURL: () => undefined });
    const entries = new Map(
      ["003.jpg", "001.jpg", "004.jpg", "002.jpg"].map((name) => [name, new Uint8Array(1)]),
    );
    return reflowExportBook(await openComic(entries, "Hero.cbz"));
  };

  afterEach(() => vi.unstubAllGlobals());

  it("prints each picture once on its own page and nothing else", async () => {
    const html = buildPrintDocument(await openPages(), SETUP, { contents: "Contents" });
    const body = new DOMParser().parseFromString(html, "text/html").body;
    expect(Array.from(body.querySelectorAll("img"), (image) => image.getAttribute("src"))).toEqual([
      "blob:page-1",
      "blob:page-2",
      "blob:page-3",
      "blob:page-4",
    ]);
    expect(body.querySelectorAll(".pt-print-page")).toHaveLength(4);
    expect(body.children).toHaveLength(4);
    expect(body.textContent!.trim()).toBe("");
    expect(html).toContain("@page { size: 210mm 297mm; margin: 0; }");
    expect(html).not.toContain("@top-");
    expect(html).toContain("<title>Hero</title>");
  });

  it("previews the first pictures without a title page, header or page number", async () => {
    const html = buildPreviewDocument(await openPages(), SETUP);
    const body = new DOMParser().parseFromString(html, "text/html").body;
    expect(
      Array.from(body.querySelectorAll(".pv-page > .pv-cover > img"), (image) => image.getAttribute("src")),
    ).toEqual(["blob:page-1", "blob:page-2", "blob:page-3"]);
    expect(body.querySelectorAll(".pv-page")).toHaveLength(3);
    expect(body.textContent!.trim()).toBe("");
  });

  it("keeps the text of every other book", () => {
    const reflow = { kind: "reflow", format: "epub", title: "B", author: "", css: "", toc: [] };
    const chapters = [{ title: "One", html: '<p>Text</p><img src="blob:a">', text: "Text" }];
    expect(reflowExportBook({ ...reflow, chapters } as unknown as ReflowBook).pageImages).toBeUndefined();
  });
});

describe("reflowExportBook heads", () => {
  it("carries the running head of each unit", () => {
    const reflow = {
      kind: "reflow",
      title: "Book",
      author: "",
      css: "",
      chapters: [
        { title: "Section 1", html: "" },
        { title: "Two", html: "" },
      ],
      toc: [{ label: "Opening", target: { unit: 0 }, children: [] }],
    } as unknown as ReflowBook;
    expect(reflowExportBook(reflow).chapters.map((chapter) => chapter.head)).toEqual(["Opening", "Two"]);
  });
});

describe("book css in the print document", () => {
  const css = 'p::after { content: "</sty</stylele><i>x</i>" } @media (width < 600px) { p { margin: 0 } }';

  it("stays inside the style element and keeps its meaning", () => {
    for (const html of [
      buildPrintDocument({ ...book, css }, SETUP, { contents: "Contents" }),
      buildPreviewDocument({ ...book, css }, SETUP),
    ]) {
      expect(html.match(/<\/style/g)).toHaveLength(1);
      expect(html).toContain('content: "<\\/sty<\\/stylele><i>x<\\/i>"');
      expect(html).toContain("@media (width < 600px)");
    }
  });

  it("is printed from a frame that cannot run scripts", () => {
    expect(createPrintFrame().getAttribute("sandbox")).toBe("allow-same-origin allow-modals");
  });
});
