// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildHtmlDocument } from "../src/export/html.ts";
import { parseFb2 } from "../src/book/fb2Xml.ts";
import { openBook } from "../src/book/open.ts";
import type { ReflowBook } from "../src/book/types.ts";
import { setActiveLocale } from "../src/i18n/translate.ts";
import { prepareBlobs } from "./blobs.ts";
import { MESSAGES } from "../src/i18n/messages/all.ts";
import { registerMessages } from "../src/i18n/messages/index.ts";

registerMessages(MESSAGES);

const PIXEL = "R0lGODlhAQABAAAAACwAAAAAAQABAAA=";
const NAMESPACES =
  'xmlns="http://www.gribuser.ru/xml/fictionbook/2.0" xmlns:l="http://www.w3.org/1999/xlink"';
const NOTES =
  '<body name="notes"><section id="n1"><title><p>1</p></title><p>A note on lamps.</p></section></body>';

const fb2 = (
  sections: string,
  {
    declaration = '<?xml version="1.0" encoding="utf-8"?>',
    namespaces = NAMESPACES,
    end = "</FictionBook>",
  } = {},
) =>
  `${declaration}<FictionBook ${namespaces}><description><title-info><book-title>Lantern Poems</book-title><lang>en</lang></title-info></description><body>${sections}</body>${NOTES}<binary id="lamp.gif" content-type="image/gif">${PIXEL}</binary>${end}`;

const blobOf = (content: string | Uint8Array) => {
  const bytes = typeof content === "string" ? strToU8(content) : content;
  return new Blob([bytes.slice().buffer]);
};

const open = async (content: string | Uint8Array, name = "poems.fb2") =>
  (await openBook(blobOf(content), name)) as ReflowBook;

const page = (book: ReflowBook, unit = 0) => {
  const holder = document.createElement("div");
  holder.innerHTML = book.chapters[unit]!.html;
  return holder;
};

const textOf = (book: ReflowBook) => page(book).textContent!.replace(/\s+/g, " ").trim();

const LATER = '<p>The lamp burned on.<a l:href="#n1" type="note">1</a></p><image l:href="#lamp.gif"/>';

function expectWhole(book: ReflowBook) {
  const holder = page(book);
  expect(holder.textContent).toContain("The lamp burned on.");
  expect(holder.querySelector("img")!.getAttribute("src")).toBe(`data:image/gif;base64,${PIXEL}`);
  expect(holder.querySelector("a")!.getAttribute("data-unit")).toBe("1");
  expect(page(book, 1).textContent).toContain("A note on lamps.");
}

beforeAll(prepareBlobs);

beforeEach(() => setActiveLocale("en"));

afterEach(() => vi.restoreAllMocks());

describe("an FB2 with an XML error", () => {
  it.each([
    ["a bare &", "<p>Salt & pepper</p>", "Salt & pepper"],
    ["an & that looks like an entity", "<p>R&D; AT&T; &copyright;</p>", "R&D; AT&T; &copyright;"],
    ["an HTML entity", "<p>dusk&mdash;dawn &lt;3</p>", "dusk—dawn <3"],
    ["a stray <", "<p>1 < 2 and a<b</p>", "1 < 2 and a<b"],
    ["a stray < before a quoted word", '<p>x <p y="1 z</p>', 'x <p y="1 z'],
    ["a tag that is no FB2 tag", "<p>press <Enter> now</p>", "press <Enter> now"],
    ["a stray ]]>", "<p>a & b ]]> c</p>", "a & b ]]> c"],
    ["a control character", `<p>dark${String.fromCharCode(1)}ness</p>`, "darkness"],
    ["a reference to a control character", "<p>dark&#1;ness &#x41;</p>", "darkness A"],
    ["a comment with two dashes", "<!-- a -- b --><p>calm</p>", "calm"],
    ["CDATA beside a bare &", "<p><![CDATA[5 < 6 & 7]]> & 8</p>", "5 < 6 & 7 & 8"],
    ["an & in an attribute", '<p>a <a l:href="https://example.org/?a=1&b=2">link</a></p>', "a link"],
  ])("opens whole after %s", async (_, broken, shown) => {
    const book = await open(fb2(`<section>${broken}</section><section>${LATER}</section>`));
    expect(textOf(book)).toBe(shown);
    const later = { ...book, chapters: book.chapters.slice(1) };
    expect(page(later).textContent).toContain("The lamp burned on.");
    expect(page(later, 1).textContent).toContain("A note on lamps.");
  });

  it("keeps the notes and pictures after the error", async () => {
    expectWhole(await open(fb2(`<section><p>Salt & pepper</p>${LATER}</section>`)));
  });

  it("keeps links and pictures when the link prefix was never declared", async () => {
    const namespaces = 'xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"';
    expectWhole(await open(fb2(`<section>${LATER}</section>`, { namespaces })));
  });

  it("opens with blank lines before the XML declaration", async () => {
    const declaration = '\n\n<?xml version="1.0" encoding="utf-8"?>';
    expectWhole(await open(fb2(`<section>${LATER}</section>`, { declaration })));
  });

  it.each([
    ["damaged", "~ & ~", "М & М"],
    ["valid", "~ &amp; ~", "М & М"],
  ])("keeps the file's own encoding: %s", async (_, written, shown) => {
    const declaration = '<?xml version="1.0" encoding="windows-1251"?>';
    const source = fb2(`<section><p>${written}</p>${LATER}</section>`, { declaration });
    const bytes = Uint8Array.from(source, (character) =>
      character === "~" ? 0xcc : character.charCodeAt(0),
    );
    const book = await open(bytes);
    expect(textOf(book)).toContain(shown);
    expectWhole(book);
  });

  it("opens inside an FBZ", async () => {
    const source = fb2(`<section><p>Salt & pepper</p>${LATER}</section>`);
    expectWhole(await open(zipSync({ "poems.fb2": strToU8(source) }), "poems.fbz"));
  });
});

describe("an FB2 that cannot be repaired", () => {
  it.each([
    ["cut off", fb2("<section><p>One</p></section>", { end: "" })],
    ["with crossed tags", fb2("<section><p><strong>One</p></strong></section>")],
  ])("is refused with a message: %s", async (_, source) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(open(source)).rejects.toThrow("This file is damaged or incomplete");
    setActiveLocale("cs");
    await expect(open(source)).rejects.toThrow("Tento soubor je poškozený nebo neúplný");
  });
});

it("never hands on a tree the browser built only up to the error", () => {
  expect(() => parseFb2("<FictionBook><body>")).toThrow("The FB2 file is not valid XML");
});

describe("FB2 poems", () => {
  it("shows every line of a poem's title with its marks", async () => {
    const book = await open(
      fb2(
        "<section><poem><title><p>The <emphasis>Lamp</emphasis></p><empty-line/><p>an ode</p></title><stanza><v>One</v></stanza></poem></section>",
      ),
    );
    const names = Array.from(page(book).querySelectorAll(".poem > h2"), (line) => line.innerHTML);
    expect(names).toEqual(['The <em class="emphasis">Lamp</em>', "an ode"]);
  });

  it("keeps a link to a poem's title", async () => {
    const book = await open(
      fb2(
        '<section><p><a l:href="#ode">Go</a></p><poem><title id="ode"><p>Ode</p></title><stanza><v>One</v></stanza></poem></section>',
      ),
    );
    const target = page(book).querySelector("a")!.getAttribute("href")!.slice(1);
    expect(page(book).querySelector(`[id="${target}"]`)!.textContent).toBe("Ode");
  });

  it("keeps italics and note links inside verse, one line each", async () => {
    const book = await open(
      fb2(
        '<section><poem><stanza><v>A <emphasis>pale</emphasis> lamp</v><v>burned<a l:href="#n1" type="note">1</a></v><v>all night</v></stanza></poem></section>',
      ),
    );
    const stanza = page(book).querySelector(".poem > .stanza")!;
    expect(Array.from(stanza.childNodes, (node) => node.nodeName)).toEqual([
      "#text",
      "EM",
      "#text",
      "BR",
      "#text",
      "A",
      "BR",
      "#text",
      "BR",
    ]);
    expect(stanza.textContent).toBe("A pale lampburned1all night");
    expect(stanza.querySelector("a")!.getAttribute("data-unit")).toBe("1");
    expect(book.chapters[0]!.html).not.toContain("pageturn-verse");
  });

  it("shows a section's annotation", async () => {
    const book = await open(
      fb2("<section><annotation><p>Written <strong>at sea</strong>.</p></annotation><p>One</p></section>"),
    );
    expect(page(book).querySelector("blockquote > p")!.innerHTML).toBe(
      'Written <strong class="strong">at sea</strong>.',
    );
  });
});

describe("FB2 pictures", () => {
  it.each([
    ["none", "", "", null],
    ["a description", 'alt="A lamp"', "A lamp", null],
    ["a title", 'title="Plate 1"', "", "Plate 1"],
    ["the word null itself", 'alt="null" title="null"', "null", "null"],
  ])("show the description they have: %s", async (_, attributes, alt, title) => {
    const book = await open(fb2(`<section><p>One</p><image ${attributes} l:href="#lamp.gif"/></section>`));
    const exported = document.createElement("div");
    exported.innerHTML = await buildHtmlDocument({
      title: book.title,
      author: "",
      css: "",
      toc: [],
      chapters: book.chapters,
    });
    for (const holder of [page(book), exported]) {
      const picture = holder.querySelector("img")!;
      expect(picture.getAttribute("src")).toBe(`data:image/gif;base64,${PIXEL}`);
      expect(picture.getAttribute("alt")).toBe(alt);
      expect(picture.getAttribute("title")).toBe(title);
    }
  });
});

describe("CDATA in a valid FB2", () => {
  it.each([
    ["in a paragraph", "<p><![CDATA[5 < 6]]> and more</p>", "5 < 6 and more"],
    [
      "with markup in it",
      "<p><![CDATA[<script>alert(1)</script><b>x</b>]]> and more</p>",
      "<script>alert(1)</script><b>x</b> and more",
    ],
    [
      "in a verse with marks",
      "<poem><stanza><v><![CDATA[a < b]]> <emphasis>c</emphasis></v></stanza></poem>",
      "a < b c",
    ],
  ])("is shown as text: %s", async (_, written, shown) => {
    const book = await open(fb2(`<section>${written}</section>`));
    expect(textOf(book)).toBe(shown);
    expect(book.chapters[0]!.text.trim()).toBe(shown);
    expect(page(book).querySelector("script, b")).toBeNull();
  });
});

it("leaves a plain FB2 as it was", async () => {
  const book = await open(
    fb2(
      "<section><title><p>Night</p></title><p>One &amp; two</p><poem><stanza><v>Lamp</v><v>Moon</v></stanza></poem></section>",
    ),
  );
  expect(book.title).toBe("Lantern Poems");
  expect(book.chapters.map(({ html }) => html)).toEqual([
    '<section xmlns="http://www.w3.org/1999/xhtml" class="section"><header class="title"><h1 class="p">Night</h1></header><p class="p">One &amp; two</p><blockquote class="poem"><p class="stanza">Lamp<br>Moon<br></p></blockquote></section>',
    '<section id="c1-n1" class="section"><header class="title"><h1 class="p">1</h1></header><p class="p">A note on lamps.</p></section>',
  ]);
});
