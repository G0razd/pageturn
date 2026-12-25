// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { openEpub } from "../src/book/epub.ts";
import type { ReflowBook, TocItem } from "../src/book/types.ts";

interface Item {
  href: string;
  type?: string;
  linear?: "no";
}

const CONTAINER =
  '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';

const page = (body: string) =>
  `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Page</title></head><body>${body}</body></html>`;

const nav = (list: string) =>
  `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${list}</ol></nav></body></html>`;

const packageFile = (spine: Item[]) => {
  const items = spine.map(
    ({ href, type = "application/xhtml+xml" }, index) =>
      `<item id="s${index}" href="${href}" media-type="${type}"/>`,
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
