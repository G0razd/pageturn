// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { PagedBook } from "../src/book/types.ts";
import { htmlToMarkdown } from "../src/export/markdown.ts";
import { pagedExportBook } from "../src/export/model.ts";
import type { ExportBook } from "../src/export/model.ts";
import { bookToText, extractPageTexts } from "../src/export/text.ts";

const book: ExportBook = {
  title: "Test Book",
  author: "Ann Author",
  css: "",
  toc: [],
  chapters: [
    { title: "One", html: "<p>First  paragraph.</p><p>Second<br>line.</p>" },
    { title: "Two", html: "<h2>Two</h2><div>Loose text<p>Inner</p></div>" },
  ],
};

describe("bookToText", () => {
  it("writes chapter titles as headings with a blank line between paragraphs", () => {
    expect(bookToText(book)).toBe(
      "Test Book\n\nAnn Author\n\nOne\n\nFirst paragraph.\n\nSecond line.\n\nTwo\n\nLoose text\n\nInner",
    );
  });

  it("does not repeat a title the chapter already starts with", () => {
    expect(bookToText(book).match(/Two/g)).toHaveLength(1);
  });
});

describe("htmlToMarkdown", () => {
  it("converts headings and paragraphs", () => {
    expect(htmlToMarkdown("<h1>Big</h1><h3>Small</h3><p>Text</p>")).toBe("# Big\n\n### Small\n\nText");
  });

  it("converts emphasis, strong, code and links", () => {
    expect(
      htmlToMarkdown('<p>a <em>b</em> <strong>c</strong> <code>d</code> <a href="https://x.test/">e</a></p>'),
    ).toBe("a *b* **c** `d` [e](https://x.test/)");
  });

  it("drops links that cannot work outside the reader", () => {
    expect(htmlToMarkdown('<p><a href="blob:abc">x</a> <a href="#n1">y</a></p>')).toBe("x y");
  });

  it("converts nested and ordered lists", () => {
    expect(
      htmlToMarkdown("<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol><li>x</li><li>y</li></ol>"),
    ).toBe("- a\n  - b\n- c\n\n1. x\n2. y");
  });

  it("prefixes blockquote lines", () => {
    expect(htmlToMarkdown("<blockquote><p>One</p><p>Two</p></blockquote>")).toBe("> One\n>\n> Two");
  });

  it("escapes markdown characters in text", () => {
    expect(htmlToMarkdown("<p>2 * 3 [x]</p>")).toBe("2 \\* 3 \\[x\\]");
  });

  it("drops images unless a name is given", () => {
    const html = '<p>a<img src="blob:1" alt="Pic"></p>';
    expect(htmlToMarkdown(html)).toBe("a");
    expect(htmlToMarkdown(html, { imageName: (_, index) => `image-${index + 1}.png` })).toBe(
      "a![Pic](image-1.png)",
    );
  });
});

describe("paged text", () => {
  const makePaged = (pageCount: number) =>
    ({
      title: "Scan",
      author: "",
      kind: "paged",
      format: "pdf",
      pageCount,
      toc: [{ label: "Start", target: { unit: 21 }, children: [] }],
      pageText: vi.fn(async (index: number) => `Page ${index + 1}  text`),
    }) as unknown as PagedBook;

  it("reads every page and reports progress", async () => {
    const paged = makePaged(3);
    const progress = vi.fn();
    const pages = await extractPageTexts(paged, { onProgress: progress });
    expect(pages).toEqual(["Page 1 text", "Page 2 text", "Page 3 text"]);
    expect(paged.pageText).toHaveBeenCalledTimes(3);
    expect(progress.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  it("stops when aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(extractPageTexts(makePaged(3), { signal: controller.signal })).rejects.toThrow();
  });

  it("groups 20 pages per chapter and maps the toc onto them", () => {
    const pages = Array.from({ length: 21 }, (_, index) => `P${index + 1}`);
    const exported = pagedExportBook(makePaged(21), pages);
    expect(exported.chapters.map((chapter) => chapter.title)).toEqual(["1-20", "21-21"]);
    expect(exported.chapters[1]?.html).toBe("<p>P21</p>");
    expect(exported.toc[0]?.chapter).toBe(1);
  });
});
