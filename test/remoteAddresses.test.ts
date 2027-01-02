// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import type { FoliateBook } from "foliate-js/mobi.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openEpub } from "../src/book/epub.ts";
import { reflowBook } from "../src/book/foliate.ts";
import { openBook } from "../src/book/open.ts";
import { withoutRemoteAddresses } from "../src/book/remoteAddresses.ts";
import { sanitizeHtml } from "../src/book/sanitize.ts";
import type { ReflowBook } from "../src/book/types.ts";
import { buildEpub } from "../src/export/epub.ts";
import { buildHtmlDocument } from "../src/export/html.ts";
import { reflowExportBook } from "../src/export/model.ts";
import { buildPrintDocument } from "../src/export/printDocument.ts";
import { printTypography } from "../src/export/printOptions.ts";
import { DEFAULT_SETTINGS } from "../src/reader/settings.ts";
import { prepareBlobs } from "./blobs.ts";

const PRINT_SETUP = {
  options: { paper: "a4", margins: "normal", header: true, footer: true, toc: true },
  typography: printTypography(DEFAULT_SETTINGS),
} as const;

const BACKSLASH = String.fromCharCode(92);

const svg = (content: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${content}</svg>`;

const PLACES: [string, string][] = [
  ["a picture", '<img src="https://spy.test/1.gif" alt="Map">'],
  ["a picture without a protocol", '<img src="//spy.test/1.gif" alt="Map">'],
  ["a picture behind backslashes", `<img src="${BACKSLASH.repeat(2)}spy.test/1.gif" alt="Map">`],
  ["a picture beside the book", '<img src="images/spy.test.gif" alt="Map">'],
  ["a srcset", '<img src="blob:1" srcset="https://spy.test/1.gif 2x">'],
  ["a srcset after a picture of the book", '<img srcset="blob:1 1x,https://spy.test/1.gif 2x">'],
  ["a source of a picture", '<picture><source srcset="https://spy.test/1.webp"><img src="blob:1"></picture>'],
  ["a poster", '<video poster="https://spy.test/1.jpg"></video>'],
  ["a film", '<video src="https://spy.test/1.mp4"></video>'],
  ["a sound", '<audio><source src="https://spy.test/1.mp3"></audio>'],
  ["subtitles", '<video><track src="https://spy.test/1.vtt"></video>'],
  ["an SVG picture", svg('<image href="https://spy.test/1.png"></image>')],
  ["an SVG picture with xlink", svg('<image xlink:href="https://spy.test/1.png"></image>')],
  ["an SVG filter picture", svg('<filter id="f"><feImage href="https://spy.test/1.png"></feImage></filter>')],
  ["an SVG gradient", svg('<linearGradient id="g" href="https://spy.test/1.svg#g"></linearGradient>')],
  ["an SVG fill", svg('<rect fill="url(https://spy.test/1.svg#g) red"></rect>')],
  ["an SVG mask", svg('<rect mask="url(//spy.test/1.svg#m)"></rect>')],
  ["an SVG marker", svg('<path marker-end="url(https://spy.test/1.svg#m)"></path>')],
  ["a table background", '<table background="https://spy.test/1.png"><tr><td>1</td></tr></table>'],
  ["an inline style", '<p style="background: url(https://spy.test/1.png) red">Sea</p>'],
  ["an inline style of a formula", '<math style="background: url(https://spy.test/1.png)"><mi>x</mi></math>'],
];

describe("sanitizeHtml", () => {
  it.each(PLACES)("drops the address of %s", (_, html) => {
    expect(sanitizeHtml(html)).not.toContain("spy.test");
  });

  it("keeps the words and the rest of the look", () => {
    expect(sanitizeHtml('<img src="https://spy.test/1.gif" alt="Map">')).toBe('<img alt="Map">');
    expect(sanitizeHtml('<p style="background: url(https://spy.test/1.png) red">Sea</p>')).toBe(
      '<p style="background: url(&quot;data:,&quot;) red">Sea</p>',
    );
  });

  it.each([
    '<img src="blob:1" srcset="blob:1 1x, blob:2 2x">',
    '<img src="data:image/gif;base64,R0lGODlh">',
    '<video poster="blob:1" src="blob:2"></video>',
    '<table background="blob:1"><tbody><tr><td>1</td></tr></tbody></table>',
    '<p style="background: url(blob:1) red">Sea</p>',
    '<p title="url(https://x.test/)">Sea</p>',
    svg('<rect fill="url(#g)"></rect>'),
    svg('<a xlink:href="https://x.test/"><text>Go</text></a>'),
    '<a href="https://x.test/">Go</a>',
    '<a href="mailto:ann@x.test">Write</a>',
    '<map name="m"><area href="https://x.test/"></map>',
  ])("keeps %s", (html) => {
    expect(sanitizeHtml(html)).toBe(html);
  });
});

describe("withoutRemoteAddresses", () => {
  const escaped = (css: string) => css.replaceAll("~", BACKSLASH);

  it.each([
    ["url(https://spy.test/a)", 'url("data:,")'],
    ["URL( 'https://spy.test/a' )", 'url("data:,")'],
    ['url("//spy.test/a") red', 'url("data:,") red'],
    ['url("a)b//spy.test") red', 'url("data:,") red'],
    ["url(https://spy.test/a", 'url("data:,")'],
    ["~75rl(https://spy.test/a)", 'url("data:,")'],
    ["u~72 l(https://spy.test/a)", 'url("data:,")'],
    ["url(~68ttps://spy.test/a)", 'url("data:,")'],
    ['/* " */ url(https://spy.test/a)', '/* " */ url("data:,")'],
    ['"x\n; background: url(https://spy.test/a)', '"x\n; background: url("data:,")'],
    ['image-set("https://spy.test/a" 1x, "blob:1" 2x)', 'image-set("data:," 1x, "blob:1" 2x)'],
    [
      '-webkit-image-set("//spy.test/a" type("image/png") 1x)',
      '-webkit-image-set("data:," type("image/png") 1x)',
    ],
    ['image~-set(var(--spy, "https://spy.test/a") 1x)', 'image-set(var(--pt-no-address, "data:,") 1x)'],
  ])("empties %s", (css, clean) => {
    expect(withoutRemoteAddresses(escaped(css))).toBe(clean);
  });

  it.each([
    "url(blob:1) url( 'data:image/gif;base64,R0lGODlh' ) url(#mask)",
    '"See https://x.test/ or url(https://x.test/)"',
    "curl(https://x.test/) my-url(https://x.test/)",
    "var(--ink) calc((1px + 2px) * 3)",
    '.~31 0 { content: "~201C" }',
    'image-set("blob:1" 1x); content: "Note"',
  ])("keeps %s", (css) => {
    expect(withoutRemoteAddresses(escaped(css))).toBe(
      escaped(css).replace(`${BACKSLASH}201C"`, `${BACKSLASH}201C "`),
    );
  });
});

describe("a book with addresses on the internet", () => {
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

  const BODY = `<h1>Harbour</h1><p>The lantern burned. <a href="https://x.test/">More</a></p>${PLACES.map(([, html]) => html).join("")}`;
  const SHEET = [
    "body { --paper-picture: url(https://spy.test/var.png); background-color: url(https://spy.test/page.png) }",
    "p { background-image: url(https://spy.test/p.png); list-style-image: url(https://spy.test/l.png) }",
    "@media screen { h1 { background: url(//spy.test/h.png) } }",
    '@font-face { font-family: "Spy"; src: url(https://spy.test/f.woff2) }',
  ].join("\n");

  let asked: string[];

  beforeEach(() => {
    prepareBlobs();
    vi.stubGlobal("CSSStyleSheet", ParsedSheet);
    vi.stubGlobal("CSSFontFaceRule", window.CSSFontFaceRule ?? class {});
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const real = globalThis.fetch;
    asked = [];
    vi.stubGlobal("fetch", async (input: unknown) => {
      const url = String(input);
      if (/^(?:blob|data):/.test(url)) return real(url);
      asked.push(url);
      throw new TypeError("Failed to fetch");
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const fileOf = (content: string | Uint8Array) => {
    const bytes = typeof content === "string" ? strToU8(content) : content;
    return new Blob([bytes.slice().buffer]);
  };

  const epubFile = () =>
    zipSync({
      "META-INF/container.xml": strToU8(
        '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
      ),
      "book.opf": strToU8(
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">harbour</dc:identifier><dc:title>Harbour</dc:title></metadata><manifest><item id="one" href="one.html" media-type="text/html"/><item id="css" href="main.css" media-type="text/css"/></manifest><spine><itemref idref="one"/></spine></package>',
      ),
      "one.html": strToU8(
        `<html><head><link rel="stylesheet" href="main.css"><link rel="stylesheet" href="https://spy.test/a.css"></head><body>${BODY}</body></html>`,
      ),
      "main.css": strToU8(SHEET),
    });

  const mobiBook = () => {
    const markup = `<html><head><style>${SHEET}</style></head><body>${BODY}</body></html>`;
    return reflowBook(
      {
        sections: [{ load: async () => URL.createObjectURL(new Blob([markup])) }],
        metadata: { title: "Harbour" },
        toc: [],
        isExternal: (href: string) => href.startsWith("https:"),
        resolveHref: async () => null,
        getCover: async () => null,
        destroy: () => undefined,
      } as unknown as FoliateBook,
      "mobi",
    );
  };

  const OPENED: [string, () => Promise<ReflowBook>][] = [
    ["EPUB", async () => openEpub(fileOf(epubFile()))],
    ["MOBI", mobiBook],
    [
      "HTML",
      async () => (await openBook(fileOf(`<html><body>${BODY}</body></html>`), "a.html")) as ReflowBook,
    ],
  ];

  const everything = ({ css, colorCss, fontCss, lineCss, chapters }: ReflowBook) =>
    [css, colorCss, fontCss, lineCss, ...chapters.map(({ html }) => html)].join("\n");

  it.each(OPENED)("asks nobody when it opens from %s", async (_, open) => {
    const book = await open();
    expect(everything(book)).toContain("The lantern burned.");
    expect(everything(book)).toContain('href="https://x.test/"');
    expect(everything(book)).not.toContain("spy.test");
    expect(asked).toEqual([]);
  });

  it.each(OPENED)("asks nobody when it is exported from %s", async (_, open) => {
    const source = reflowExportBook(await open());
    const html = await buildHtmlDocument(source);
    const print = buildPrintDocument(source, PRINT_SETUP, { contents: "Contents" });
    const epub = new TextDecoder("latin1").decode(await buildEpub(source));
    expect(html).toContain("The lantern burned.");
    expect(print).toContain("The lantern burned.");
    expect(epub).toContain("OEBPS/style.css");
    for (const exported of [html, print]) expect(exported).not.toContain("spy.test");
    expect(asked).toEqual([]);
  });

  it("asks nobody for the cover of an FB2", async () => {
    const cover = async (href: string) => {
      const xml = `<?xml version="1.0"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink"><description><title-info><book-title>Harbour</book-title><coverpage><image l:href="${href}"/></coverpage></title-info></description><body><section><p>The lantern burned.</p></section></body><binary id="c.gif" content-type="image/gif">R0lGODlhAQABAAAAACwAAAAAAQABAAA=</binary></FictionBook>`;
      return ((await openBook(fileOf(xml), "a.fb2")) as ReflowBook).coverUrl;
    };
    expect(await cover("https://spy.test/c.jpg")).toBeUndefined();
    expect(asked).toEqual([]);
    expect(await cover("#c.gif")).toMatch(/^blob:/);
  });
});
