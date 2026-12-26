// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { parseRtf } from "../src/book/rtf.ts";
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

const textOf = (html: string, title = "") =>
  bookToText({ title: "", author: "", css: "", toc: [], chapters: [{ title, html }] });

const TABLE =
  "<table><caption>People</caption><thead><tr><th>Name</th><th>Age</th></tr></thead><tbody><tr><td><p>John</p><p>Smith</p></td><td>42</td></tr><tr><td></td><td>7</td></tr></tbody></table>";

const RTF_TABLE = String.raw`{\rtf1\ansi\pard Before\par\trowd\cellx1000\cellx2000\pard\intbl Name\cell Age\cell\row\trowd\cellx1000\cellx2000\pard\intbl John\cell 42\cell\row\pard After\par}`;

const LINES_IN_ITALICS = "<p><i>First line<br/>second line</i></p>";
const OLD_WRAPPERS =
  '<font size="3"><p>One</p><p>Two</p></font><center>Three</center><center>Four</center>Five';
const STANZA = '<p class="stanza">Roses are red,<br>violets are blue.<br></p><p>Prose\nafter.</p>';

describe("bookToText", () => {
  it("keeps line breaks and paragraphs inside inline elements", () => {
    expect(textOf(LINES_IN_ITALICS)).toBe("First line\nsecond line");
    expect(textOf(OLD_WRAPPERS)).toBe("One\n\nTwo\n\nThree\n\nFour\n\nFive");
    expect(textOf("<p>Hello <b>big</b> <i>world<p>Next</p></i></p>")).toBe("Hello big world\n\nNext");
  });

  it("keeps the verses of a stanza on their own lines", () => {
    expect(textOf(STANZA)).toBe("Roses are red,\nviolets are blue.\n\nProse after.");
    expect(textOf("<pre>one\n  two</pre>")).toBe("one\ntwo");
  });

  it("writes each table row as one line with tabs between the cells", () => {
    expect(textOf(`<p>Before</p>${TABLE}<p>After</p>`)).toBe(
      "Before\n\nPeople\n\nName\tAge\nJohn Smith\t42\n\t7\n\nAfter",
    );
    expect(textOf(parseRtf(RTF_TABLE).html)).toBe("Before\n\nName\tAge\nJohn\t42\n\nAfter");
  });

  it("reads a table with one column as ordinary paragraphs", () => {
    expect(textOf("<table><tr><td><p>One</p><p>Two<br>lines</p></td></tr></table>")).toBe(
      "One\n\nTwo\nlines",
    );
  });

  it("does not repeat a title that the chapter breaks over two lines", () => {
    expect(textOf("<h2>Chapter 1<br>\nThe Start</h2><p>Text</p>", "Chapter 1 The Start")).toBe(
      "Chapter 1\nThe Start\n\nText",
    );
  });

  it("writes chapter titles as headings with a blank line between paragraphs", () => {
    expect(bookToText(book)).toBe(
      "Test Book\n\nAnn Author\n\nOne\n\nFirst paragraph.\n\nSecond\nline.\n\nTwo\n\nLoose text\n\nInner",
    );
  });

  it("does not repeat a title the chapter already starts with", () => {
    expect(bookToText(book).match(/Two/g)).toHaveLength(1);
  });
});

describe("htmlToMarkdown", () => {
  it("keeps line breaks and paragraphs inside inline elements", () => {
    expect(htmlToMarkdown(LINES_IN_ITALICS)).toBe("*First line  \nsecond line*");
    expect(htmlToMarkdown(OLD_WRAPPERS)).toBe("One\n\nTwo\n\nThree\n\nFour\n\nFive");
    expect(htmlToMarkdown("<p>a <code>b<br>c</code></p>")).toBe("a `b  \nc`");
    expect(htmlToMarkdown("<pre>one<br>two</pre>")).toBe("```\none\ntwo\n```");
    expect(htmlToMarkdown("<h2><div>One</div><div>Two</div></h2>")).toBe("## One Two");
  });

  it("keeps emphasis and links around paragraphs", () => {
    expect(htmlToMarkdown("<div>So <i>it is<p>One</p><p>Two</p></i></div>")).toBe(
      "So *it is*\n\n*One*\n\n*Two*",
    );
    expect(htmlToMarkdown('<a href="https://x.test/"><div>Site</div></a>')).toBe("[Site](https://x.test/)");
  });

  it("writes each table row as one line with bars between the cells", () => {
    expect(htmlToMarkdown(TABLE)).toBe("People\n\nName | Age  \nJohn Smith | 42  \n | 7");
    expect(htmlToMarkdown(parseRtf(RTF_TABLE).html)).toBe("Before\n\nName | Age  \nJohn | 42\n\nAfter");
  });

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
      toc: [{ label: "Start", target: { unit: 20 }, children: [] }],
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

  it("keeps soft and typographic hyphens only where they split a word at a line end", async () => {
    const paged = {
      ...makePaged(1),
      pageText: async () => "exam\u00AD \nple re\u00ADal\nwell\u2010known mis\u2010",
    };
    expect(await extractPageTexts(paged)).toEqual(["exam-\nple real\nwell\u2010known mis-"]);
  });

  it("stops when aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(extractPageTexts(makePaged(3), { signal: controller.signal })).rejects.toThrow();
  });

  it("points the contents to a page with only its header, although text runs on around it", () => {
    const pages = ["Plates\none line and", "Plates", "Plates\nthe next line."];
    const toc = [{ label: "Plate", target: { unit: 1 }, children: [] }];
    const exported = pagedExportBook({ ...makePaged(3), toc }, pages);
    expect(exported.toc[0]?.anchor).toBe("page-2");
    expect(exported.chapters[0]?.html).toContain('<p><a id="page-2"></a>Plates</p>');
  });

  it("groups 20 pages per chapter and maps the toc onto them", () => {
    const pages = Array.from({ length: 21 }, (_, index) => `P${index + 1}.`);
    const exported = pagedExportBook(makePaged(21), pages);
    expect(exported.chapters.map((chapter) => chapter.title)).toEqual(["1-20", "21-21"]);
    expect(exported.chapters[1]?.html).toBe('<p><a id="page-21"></a>P21.</p>');
    expect(exported.toc[0]).toMatchObject({ chapter: 1, anchor: "page-21" });
  });
});
