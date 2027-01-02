// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openEpub } from "../src/book/epub.ts";
import type { ReflowBook, TocItem } from "../src/book/types.ts";

interface Item {
  href: string;
  type?: string;
  linear?: "no";
  unlisted?: boolean;
}

const CONTAINER =
  '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';

const page = (body: string) =>
  `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Page</title></head><body>${body}</body></html>`;

const nav = (list: string) =>
  `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${list}</ol></nav></body></html>`;

const packageFile = (spine: Item[]) => {
  const items = spine.map(({ href, type = "application/xhtml+xml", unlisted }, index) =>
    unlisted ? "" : `<item id="s${index}" href="${href}" media-type="${type}"/>`,
  );
  const refs = spine.map(
    ({ linear }, index) => `<itemref idref="s${index}"${linear ? ` linear="${linear}"` : ""}/>`,
  );
  return `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">lantern</dc:identifier><dc:title>Lantern Tales</dc:title></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${items.join("")}</manifest><spine>${refs.join("")}</spine></package>`;
};

async function open(spine: Item[], files: Record<string, string>, toc = ""): Promise<ReflowBook> {
  const entries = {
    "META-INF/container.xml": CONTAINER,
    "OEBPS/book.opf": packageFile(spine),
    "OEBPS/nav.xhtml": nav(toc),
    ...Object.fromEntries(Object.entries(files).map(([name, text]) => [`OEBPS/${name}`, text])),
  };
  const bytes = zipSync(
    Object.fromEntries(Object.entries(entries).map(([name, text]) => [name, strToU8(text)])),
  );
  return openEpub({ arrayBuffer: async () => new Uint8Array(bytes).buffer } as unknown as Blob);
}

const texts = (book: ReflowBook) => book.chapters.map((chapter) => chapter.text);
const labels = (items: TocItem[]) => items.map((item) => item.label);

function linksOf(book: ReflowBook, unit: number) {
  const holder = document.createElement("div");
  holder.innerHTML = book.chapters[unit]!.html;
  return Array.from(holder.querySelectorAll("a")).map((link) => ({
    text: link.textContent,
    href: link.getAttribute("href"),
    unit: link.getAttribute("data-unit"),
  }));
}

function refuseNetwork() {
  const real = globalThis.fetch;
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (input: unknown) => {
    const url = String(input);
    if (url.startsWith("blob:")) return real(url);
    asked.push(url);
    throw new TypeError("Failed to fetch");
  });
  return asked;
}

afterEach(() => vi.unstubAllGlobals());

describe("a contents list with an entry that has no text", () => {
  it("opens, and calls the entry Untitled", async () => {
    const book = await open(
      [{ href: "one.xhtml" }],
      { "one.xhtml": page("<p>The lantern burned.</p>") },
      '<li><a href="one.xhtml"/></li><li><p><a href="one.xhtml">Wrapped</a></p></li><li><a href="one.xhtml">One</a></li>',
    );
    expect(labels(book.toc)).toEqual(["Untitled", "Untitled", "One"]);
    expect(texts(book)).toEqual(["The lantern burned."]);
  });
});

describe("a chapter whose file name is encoded in the book", () => {
  it.each([
    ["Q%26A.xhtml", "Q&A.xhtml"],
    ["one%2Ctwo.xhtml", "one,two.xhtml"],
    ["one%2Btwo.xhtml", "one+two.xhtml"],
    ["part%231.xhtml", "part#1.xhtml"],
    ["a%20b%26c.xhtml", "a b&c.xhtml"],
  ])("finds %s in the ZIP as %s", async (href, name) => {
    const asked = refuseNetwork();
    const book = await open([{ href }], { [name]: page("<p>The lantern burned.</p>") });
    expect(texts(book)).toEqual(["The lantern burned."]);
    expect(asked).toEqual([]);
  });

  it("finds a name that is encoded in the ZIP too", async () => {
    const book = await open([{ href: "Q%26A.xhtml" }], { "Q%26A.xhtml": page("<p>Encoded twice.</p>") });
    expect(texts(book)).toEqual(["Encoded twice."]);
  });
});

describe("a chapter whose file is missing", () => {
  const NOTE = "This chapter is missing from the file.";
  const two = { "two.xhtml": page("<p>Morning came.</p>") };

  it.each([
    ["not in the ZIP", "one.xhtml", undefined, {}],
    ["empty", "one.xhtml", undefined, { "one.xhtml": "" }],
    ["named with a stray percent sign", "100%25.xhtml", undefined, {}],
    ["of an old document type", "one.html", "text/x-oeb1-document", {}],
  ])("shows a note when it is %s, without the network", async (_, href, type, files) => {
    const asked = refuseNetwork();
    const book = await open([{ href, type }, { href: "two.xhtml" }], { ...files, ...two });
    expect(texts(book)).toEqual([NOTE, "Morning came."]);
    expect(asked).toEqual([]);
  });
});

describe("a section outside the reading order", () => {
  const spine: Item[] = [
    { href: "one.xhtml" },
    { href: "notes.xhtml", linear: "no" },
    { href: "ad.xhtml", linear: "no" },
    { href: "two.xhtml" },
  ];
  const files = {
    "one.xhtml": page('<p>The lantern burned.<a href="notes.xhtml#n1">1</a></p>'),
    "notes.xhtml": page('<p id="n1">A lamp. <a href="one.xhtml">back</a></p>'),
    "ad.xhtml": page("<p>Buy more books.</p>"),
    "two.xhtml": page("<p>Morning came.</p>"),
  };

  it("comes last when the text links to it, and its links work both ways", async () => {
    const book = await open(spine, files);
    expect(texts(book)).toEqual(["The lantern burned.1", "Morning came.", "A lamp. back"]);
    expect(linksOf(book, 0)).toEqual([{ text: "1", href: "#c2-n1", unit: "2" }]);
    expect(linksOf(book, 2)).toEqual([{ text: "back", href: "#c0", unit: "0" }]);
  });

  it("comes last when only a nested contents entry links to it", async () => {
    const book = await open(
      spine,
      { ...files, "one.xhtml": page("<p>The lantern burned.</p>") },
      '<li><a href="one.xhtml">One</a><ol><li><a href="notes.xhtml">Notes</a></li></ol></li>',
    );
    expect(texts(book)).toEqual(["The lantern burned.", "Morning came.", "A lamp. back"]);
    expect(book.toc[0]!.children[0]!.target).toEqual({ unit: 2 });
  });

  it("is loaded when a loaded notes section links to it, in the order of the book", async () => {
    const book = await open([{ href: "more.xhtml", linear: "no" }, ...spine], {
      ...files,
      "more.xhtml": page("<p>More on lamps.</p>"),
      "notes.xhtml": page('<p id="n1">A lamp. <a href="more.xhtml">more</a></p>'),
    });
    expect(texts(book)).toEqual(["The lantern burned.1", "Morning came.", "More on lamps.", "A lamp. more"]);
  });

  it("stays out when nothing links to it", async () => {
    const book = await open(spine, { ...files, "one.xhtml": page("<p>The lantern burned.</p>") });
    expect(texts(book)).toEqual(["The lantern burned.", "Morning came."]);
  });
});

describe("a reading order that names an item the book does not have", () => {
  const spine: Item[] = [
    { href: "one.xhtml" },
    { href: "ghost.xhtml", unlisted: true },
    { href: "two.xhtml" },
    { href: "three.xhtml" },
  ];
  const files = {
    "one.xhtml": page(
      '<p>The lantern burned. <a href="two.xhtml">on</a> <a href="three.xhtml#end">end</a></p>',
    ),
    "two.xhtml": page('<p>Morning came. <a href="one.xhtml">back</a></p>'),
    "three.xhtml": page('<p id="end">The lamp went out.</p>'),
  };
  const toc =
    '<li><a href="one.xhtml">One</a></li><li><a href="two.xhtml">Two</a></li><li><a href="three.xhtml">Three</a></li>';

  it("opens the chapter each contents entry names", async () => {
    const book = await open(spine, files, toc);
    expect(texts(book)).toEqual(["The lantern burned. on end", "Morning came. back", "The lamp went out."]);
    expect(book.toc.map(({ label, target }) => [label, target])).toEqual([
      ["One", { unit: 0 }],
      ["Two", { unit: 1 }],
      ["Three", { unit: 2 }],
    ]);
  });

  it("opens the chapter each link names", async () => {
    const book = await open(spine, files, toc);
    expect(linksOf(book, 0)).toEqual([
      { text: "on", href: "#c1", unit: "1" },
      { text: "end", href: "#c2-end", unit: "2" },
    ]);
    expect(linksOf(book, 1)).toEqual([{ text: "back", href: "#c0", unit: "0" }]);
  });
});

describe("a style sheet that only imports others", () => {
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

  const LINKED = page("<p>The lantern burned.</p>").replace(
    "</head>",
    '<link rel="stylesheet" href="css/main.css"/></head>',
  );
  const sheets = ["main", "base", "verse"].map((name) => ({ href: `css/${name}.css`, type: "text/css" }));

  async function cssOf(files: Record<string, string>) {
    vi.stubGlobal("CSSStyleSheet", ParsedSheet);
    vi.stubGlobal("CSSFontFaceRule", class {});
    const asked = refuseNetwork();
    const book = await open([{ href: "one.xhtml" }, ...sheets], { "one.xhtml": LINKED, ...files });
    expect(book.chapters[0]!.text).toBe("The lantern burned.");
    expect(asked).toEqual([]);
    return book.css;
  }

  it("gives the book the look of the imported ones", async () => {
    const css = await cssOf({
      "css/main.css": '@import "base.css";',
      "css/base.css": "@import url(verse.css); p { text-indent: 1em; position: absolute }",
      "css/verse.css": ".verse { text-align: center }",
    });
    expect(css).toBe(".book-content .verse { text-align: center; }\n.book-content p { text-indent: 1em; }");
  });

  it("leaves out an import that comes back to itself", async () => {
    const css = await cssOf({
      "css/main.css": '@import "main.css"; @import "base.css"; p { text-indent: 1em }',
      "css/base.css": '@import "main.css"; .verse { text-align: center }',
      "css/verse.css": "",
    });
    expect(css).toBe(".book-content .verse { text-align: center; }\n.book-content p { text-indent: 1em; }");
  });

  it("leaves out a missing file and an address on the internet", async () => {
    const css = await cssOf({
      "css/main.css":
        '@import "verse.css"; @import "gone.css"; @import url(https://fonts.example/a.css); p { text-indent: 1em }',
    });
    expect(css).toBe(".book-content p { text-indent: 1em; }");
  });
});
