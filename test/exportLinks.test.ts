// @vitest-environment jsdom
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { linkChapters } from "../src/book/htmlBook.ts";
import { splitLargeChapters } from "../src/book/splitChapters.ts";
import type { ReflowBook } from "../src/book/types.ts";
import { buildEpub } from "../src/export/epub.ts";
import { buildHtmlDocument } from "../src/export/html.ts";
import { reflowExportBook } from "../src/export/model.ts";

const SOURCE = [
  '<p id="start">One<a href="#note 5">5</a><a href="#pozn%á">6</a><a href="#nowhere">7</a></p>',
  `<div><p id="long">Two</p><p>${"a".repeat(20_000)}</p><p id="tail">${"b".repeat(20_000)}</p></div>`,
  '<p id="note 5">Note<a href="#start">back</a><a href="#tail">tail</a></p><p id="pozn%á">Six</p>',
];

function notesBook(): ReflowBook {
  const pieces = SOURCE.map((html) => {
    const piece = document.createElement("div");
    piece.innerHTML = html;
    return piece;
  });
  linkChapters(pieces);
  const whole = '<p><a href="#c1" data-unit="1">second</a><a href="#c9" data-unit="9">gone</a></p>';
  const chapters = [...pieces.map((piece) => piece.innerHTML), whole].map((html, index) => ({
    html,
    text: "",
    title: `Chapter ${index + 1}`,
  }));
  return splitLargeChapters({
    kind: "reflow",
    format: "epub",
    title: "Notes",
    author: "",
    css: "",
    chapters,
    toc: [
      { label: "Tail", target: { unit: 1, anchor: "c1-tail" }, children: [] },
      { label: "Notes", target: { unit: 2 }, children: [] },
      { label: "Lost", target: { unit: 2, anchor: "c2-lost" }, children: [] },
    ],
    destroy() {},
  });
}

const linksOf = (root: ParentNode) =>
  Array.from(root.querySelectorAll("a")).map((link) => [link.textContent, link.getAttribute("href")]);

async function epubDocuments() {
  const files = unzipSync(await buildEpub(reflowExportBook(notesBook())));
  return new Map(
    Object.entries(files)
      .filter(([name]) => name.endsWith(".xhtml"))
      .map(([name, bytes]) => [
        name.replace("OEBPS/", ""),
        new DOMParser().parseFromString(new TextDecoder().decode(bytes), "application/xhtml+xml"),
      ]),
  );
}

describe("links in an exported EPUB", () => {
  it("point to the file and id of their target", async () => {
    const documents = await epubDocuments();
    expect(linksOf(documents.get("chapter-1.xhtml")!)).toEqual([
      ["5", "chapter-3.xhtml#c2-note%205"],
      ["6", "chapter-3.xhtml#c2-pozn%25%C3%A1"],
      ["7", null],
    ]);
    expect(linksOf(documents.get("chapter-3.xhtml")!)).toEqual([
      ["back", "chapter-1.xhtml#c0-start"],
      ["tail", "chapter-2.xhtml#c1-tail"],
    ]);
    expect(linksOf(documents.get("chapter-4.xhtml")!)).toEqual([
      ["second", "chapter-2.xhtml"],
      ["gone", null],
    ]);
  });

  it("list contents entries with their place inside the chapter", async () => {
    expect(linksOf((await epubDocuments()).get("nav.xhtml")!)).toEqual([
      ["Tail", "chapter-2.xhtml#c1-tail"],
      ["Notes", "chapter-3.xhtml"],
      ["Lost", "chapter-3.xhtml"],
    ]);
  });

  it("all resolve to a file and an id that exist", async () => {
    const documents = await epubDocuments();
    let checked = 0;
    for (const document of documents.values()) {
      for (const link of Array.from(document.querySelectorAll("a[href]"))) {
        const [file, fragment] = link.getAttribute("href")!.split("#");
        const target = documents.get(file!);
        expect(target).toBeDefined();
        if (fragment) expect(target!.getElementById(decodeURIComponent(fragment))).not.toBeNull();
        checked += 1;
      }
    }
    expect(checked).toBe(8);
  });
});

describe("links in an exported HTML file", () => {
  it("point to an id that exists", async () => {
    const html = await buildHtmlDocument(reflowExportBook(notesBook()));
    const document = new DOMParser().parseFromString(html, "text/html");
    expect(linksOf(document)).toEqual([
      ["Tail", "#c1-tail"],
      ["Notes", "#ch-2"],
      ["Lost", "#ch-2"],
      ["5", "#c2-note 5"],
      ["6", "#c2-pozn%á"],
      ["7", null],
      ["back", "#c0-start"],
      ["tail", "#c1-tail"],
      ["second", "#ch-1"],
      ["gone", null],
    ]);
    for (const link of Array.from(document.querySelectorAll("a[href]")))
      expect(document.getElementById(link.getAttribute("href")!.slice(1))).not.toBeNull();
  });
});
