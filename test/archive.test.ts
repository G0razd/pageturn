// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { openBook } from "../src/book/open.ts";
import type { ReflowBook } from "../src/book/types.ts";
import { fetchBook } from "../src/remote/fetchBook.ts";
import { prepareBlobs } from "./blobs.ts";

const PICTURE = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const OTHER_PICTURE = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 1]);
const STORY = "The lantern burned all night. ".repeat(300);
const FB2 = strToU8(
  "<FictionBook><description><title-info><book-title>Lantern</book-title></title-info></description><body><section><p>It burned.</p></section></body></FictionBook>",
);

const page = (body: string) =>
  strToU8(`<html><head><title>The Lantern</title></head><body>${body}</body></html>`);

async function open(files: Record<string, Uint8Array>, name = "book.zip") {
  const book = await openBook(new Blob([zipSync(files, { level: 0 }).slice().buffer]), name);
  return book as ReflowBook;
}

const allText = (book: ReflowBook) => book.chapters.map(({ text }) => text).join(" ");
const sources = (book: ReflowBook) =>
  Array.from(
    book.chapters
      .map(({ html }) => html)
      .join("")
      .matchAll(/(?:src|href)="([^"]*)"/g),
    ([, source]) => source!,
  );

let made: Blob[];
let revoked: string[];

beforeAll(prepareBlobs);

beforeEach(() => {
  made = [];
  revoked = [];
  URL.createObjectURL = (blob) => `blob:test/${made.push(blob as Blob)}`;
  URL.revokeObjectURL = (url) => void revoked.push(url);
  vi.stubGlobal("fetch", async () => new Response("", { headers: { "content-type": "image/jpeg" } }));
});

afterEach(() => vi.unstubAllGlobals());

describe("a ZIP that starts with a picture", () => {
  it("opens the e-book after it", async () => {
    const book = await open({ "cover.jpg": PICTURE, "book.fb2": FB2 });
    expect([book.format, book.title]).toEqual(["fb2", "Lantern"]);
  });

  it("opens as a comic when it holds only pictures", async () => {
    const book = await open({ "2.jpg": PICTURE, "1.jpg": PICTURE });
    expect([book.format, book.chapters.map(({ title }) => title)]).toEqual(["cbz", ["1", "2"]]);
  });

  it("opens as a comic when it is named .cbz, whatever else it holds", async () => {
    const book = await open({ "1.jpg": PICTURE, "book.fb2": FB2 }, "book.cbz");
    expect([book.format, book.chapters.length]).toEqual(["cbz", 1]);
  });

  it("opens as a comic of one picture beside a short note", async () => {
    const book = await open({ "1.jpg": PICTURE, "note.txt": strToU8("Scanned by hand.") });
    expect([book.format, book.chapters.length]).toEqual(["cbz", 1]);
  });
});

describe("a zipped web page", () => {
  it("opens its text with the pictures from its folder", async () => {
    const book = await open({
      "pg/images/cover.jpg": PICTURE,
      "pg/images/Map 1.JPG": OTHER_PICTURE,
      "pg/book.htm": page(
        `<h1>One</h1><p>${STORY}</p><img src="images/cover.jpg" srcset="images/big.jpg 2x"><img src="./images/map%201.jpg"><img src="images/none.jpg">`,
      ),
    });
    expect([book.format, book.title]).toEqual(["html", "The Lantern"]);
    expect(allText(book)).toContain("The lantern burned all night.");
    expect(sources(book)).toEqual(["blob:test/1", "blob:test/2"]);
    expect(book.chapters.some(({ html }) => html.includes("srcset"))).toBe(false);
    expect(made.map(({ type, size }) => [type, size])).toEqual([
      ["image/jpeg", 8],
      ["image/jpeg", 6],
    ]);
    book.destroy();
    expect(revoked).toEqual(["blob:test/1", "blob:test/2"]);
  });

  it("shows a picture held in a drawing or in a picture element with other sizes", async () => {
    const book = await open({
      "book.html": page(
        `<p>${STORY}</p><svg><image xlink:href="a.jpg"></image></svg><picture><source srcset="big.jpg"><img src="b.jpg"></picture>`,
      ),
      "a.jpg": PICTURE,
      "b.jpg": PICTURE,
    });
    expect(sources(book)).toEqual(["blob:test/1", "blob:test/2"]);
    expect(book.chapters.some(({ html }) => html.includes("<source"))).toBe(false);
  });

  it("opens a short page that shows most of the pictures", async () => {
    const text = "The lantern burned all night. ".repeat(7);
    const book = await open({
      "index.html": page(`<p>${text}</p><img src="a.jpg"><img src="b.jpg">`),
      "a.jpg": PICTURE,
      "b.jpg": PICTURE,
      "c.jpg": PICTURE,
    });
    expect([book.format, sources(book)]).toEqual(["html", ["blob:test/1", "blob:test/2"]]);
  });

  it("takes its name from the ZIP when the page has no title", async () => {
    const book = await open(
      { "index.html": strToU8(`<html><body><p>${STORY}</p></body></html>`) },
      "Lamp.zip",
    );
    expect([book.format, book.title]).toEqual(["html", "Lamp"]);
  });

  it("keeps every page of a scanned text beside one HTML index", async () => {
    const book = await open({
      "index.html": page("<p>Index</p>"),
      "1.txt": strToU8("The first page burned."),
      "2.txt": strToU8("The second page burned."),
    });
    expect(book.format).toBe("txt");
    expect(allText(book)).toContain("The first page burned.");
    expect(allText(book)).toContain("The second page burned.");
  });

  it("keeps the years and drops the page numbers of a scanned text", async () => {
    const book = await open({
      "1.txt": strToU8("It was in the spring of\n1914\n\n11"),
      "2.txt": strToU8("that the lantern burned.\n\n12"),
    });
    expect(allText(book)).toContain("1914");
    expect(allText(book)).not.toMatch(/11|12/);
  });

  it("carries a sentence over two text files that end with a line break", async () => {
    const book = await open({
      "1.txt": strToU8("It was in the spring of\n"),
      "2.txt": strToU8("the year that the lantern burned.\n\n"),
    });
    expect(book.chapters.map(({ html }) => html).join("")).toContain(
      "<p>It was in the spring of the year that the lantern burned.</p>",
    );
  });

  it("opens a long text file beside more pictures", async () => {
    const book = await open({ "a.jpg": PICTURE, "b.jpg": PICTURE, "story.txt": strToU8(STORY) });
    expect(book.format).toBe("txt");
  });
});

describe("a comic ZIP with a note", () => {
  const pictures = { "1.jpg": PICTURE, "2.jpg": PICTURE, "3.jpg": PICTURE };

  it("stays a comic beside a short text", async () => {
    const book = await open({ "a.txt": strToU8("Scanned by hand."), ...pictures });
    expect([book.format, book.chapters.length]).toEqual(["cbz", 3]);
  });

  it("stays a comic beside a short HTML note with one picture", async () => {
    const note = page(`<p>${"Scanned by hand with care. ".repeat(12)}</p><img src="1.jpg">`);
    const book = await open({ "a.html": note, ...pictures });
    expect([book.format, book.chapters.length]).toEqual(["cbz", 3]);
  });

  it("stays a comic beside an HTML index that shows every picture, and its script is not text", async () => {
    const index = page(
      `<script>${STORY}</script><img src="1.jpg"><img src="2.jpg"><img src="3.jpg"><p>Page index</p>`,
    );
    const book = await open({ "a.html": index, ...pictures });
    expect([book.format, book.chapters.length]).toEqual(["cbz", 3]);
  });
});

describe("a link served as plain text", () => {
  async function openLink(url: string, body: Uint8Array) {
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(body.slice().buffer, { headers: { "content-type": "text/plain; charset=utf-8" } }),
    );
    const { blob, name } = await fetchBook(url, () => undefined);
    return (await openBook(new Blob([await blob.arrayBuffer()]), name)) as ReflowBook;
  }

  it("opens as text when its name has no known ending", async () => {
    const book = await openLink("https://www.gutenberg.org/ebooks/1342.txt.utf-8", strToU8(STORY));
    expect([book.format, book.title]).toEqual(["txt", "1342"]);
  });

  it("opens as the book it is", async () => {
    const book = await openLink("https://x.org/read/1342", FB2);
    expect([book.format, book.title]).toEqual(["fb2", "Lantern"]);
  });
});
