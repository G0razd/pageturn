// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineGroupBy } from "../src/book/groupBy.ts";

const MISSING_BEFORE_SAFARI_17_4 = [
  [Promise, "withResolvers"],
  [Object, "groupBy"],
  [Map, "groupBy"],
] as const;

type GroupBy<Groups> = (items: string[], keyOf: (item: string, index: number) => unknown) => Groups;

const EPUB_FILES = {
  "META-INF/container.xml":
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  "book.opf":
    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">lantern</dc:identifier><dc:title>Lantern Tales</dc:title><dc:creator>Ann Writer</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/></spine></package>',
  "one.xhtml":
    '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>One</title></head><body><p>The lantern burned.</p></body></html>',
};

const PDF_FILE = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj
trailer<</Size 4/Root 1 0 R>>
%%EOF`;

const bookFile = (bytes: Uint8Array) =>
  ({ arrayBuffer: async () => new Uint8Array(bytes).buffer }) as unknown as Blob;

const fileUrl = (path: string) =>
  new URL(path.replace(/^\//, "../").replace(/[?].*$/, ""), import.meta.url).href;

describe("a browser from before Safari 17.4", () => {
  const originals = MISSING_BEFORE_SAFARI_17_4.map(
    ([owner, name]) => [owner, name, Object.getOwnPropertyDescriptor(owner, name)] as const,
  );

  beforeEach(() => {
    vi.resetModules();
    for (const [owner, name] of originals) Reflect.deleteProperty(owner, name);
  });

  afterEach(() => {
    for (const [owner, name, original] of originals) {
      if (original) Object.defineProperty(owner, name, original);
      else Reflect.deleteProperty(owner, name);
    }
  });

  it("opens an EPUB", async () => {
    const { openEpub } = await import("../src/book/epub.ts");
    const files = Object.entries(EPUB_FILES).map(([name, text]) => [name, strToU8(text)]);
    const book = await openEpub(bookFile(zipSync(Object.fromEntries(files))));
    expect(book.title).toBe("Lantern Tales");
    expect(book.author).toBe("Ann Writer");
  });

  it("opens a PDF, with a library and a worker that bring what is missing", async () => {
    const { openPdf } = await import("../src/book/pdf.ts");
    expect("withResolvers" in Promise).toBe(true);

    const { GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const workerFile = fileUrl(GlobalWorkerOptions.workerSrc);
    GlobalWorkerOptions.workerSrc = workerFile;
    const book = await openPdf(bookFile(strToU8(PDF_FILE)), "lantern.pdf");
    expect(book.pageCount).toBe(1);
    expect(book.title).toBe("lantern");

    Reflect.deleteProperty(Promise, "withResolvers");
    await import(/* @vite-ignore */ `${workerFile}?fresh`);
    expect("withResolvers" in Promise).toBe(true);
  });
});

describe("a browser from before Safari 16.4", () => {
  it("finds no lookbehind in the source, which would stop the whole app", () => {
    const sources = import.meta.glob<string>("../src/**/*.{ts,tsx}", {
      query: "?raw",
      import: "default",
      eager: true,
    });
    expect(Object.keys(sources)).toContain("../src/book/displayTitle.ts");
    const withLookbehind = Object.entries(sources).filter(([, text]) => /\(\?<[=!]/.test(text));
    expect(withLookbehind.map(([path]) => path)).toEqual([]);
  });
});

describe("defineGroupBy", () => {
  const words = ["ink", "page", "pen", "leaf"];

  it("groups in order, by position too", () => {
    const objectType: { groupBy?: GroupBy<object> } = {};
    const mapType: { groupBy?: GroupBy<Map<unknown, string[]>> } = {};
    defineGroupBy(objectType, mapType);
    expect({ ...objectType.groupBy!(words, (word) => word.length) }).toEqual({
      3: ["ink", "pen"],
      4: ["page", "leaf"],
    });
    expect([...mapType.groupBy!(words, (_, index) => index > 1)]).toEqual([
      [false, ["ink", "page"]],
      [true, ["pen", "leaf"]],
    ]);
  });

  it("leaves the browser's own functions in place", () => {
    const own = () => "own";
    const objectType = { groupBy: own };
    const mapType = { groupBy: own };
    defineGroupBy(objectType, mapType);
    expect(objectType.groupBy).toBe(own);
    expect(mapType.groupBy).toBe(own);
  });
});
