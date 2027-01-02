// @vitest-environment jsdom
import { unzipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { documentBook } from "../src/book/htmlBook.ts";
import { scopeSelectors } from "../src/book/sanitize.ts";
import { buildEpub } from "../src/export/epub.ts";
import { buildHtmlDocument } from "../src/export/html.ts";
import { reflowExportBook, type ExportBook } from "../src/export/model.ts";

const COVER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]);
const PLATE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 2]);
const COVER_DATA = "data:image/png;base64,iVBORwE=";
const PLATE_DATA = "data:image/png;base64,iVBORwI=";
const PICTURES: Record<string, Uint8Array> = {
  "blob:cover": COVER,
  "blob:cover-page": COVER,
  "blob:plate": PLATE,
};

const svgPage = (address: string) =>
  `<div><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 60 80"><image width="60" height="80" ${address}></image></svg></div>`;

const bookOf = (parts: Partial<ExportBook>): ExportBook => ({
  title: "Lantern",
  author: "Ann",
  language: "en",
  css: "",
  toc: [],
  chapters: [],
  ...parts,
});

const VERSE = bookOf({
  css: ".book-content .thought { font-style: italic; }\n.book-content p.verse { text-align: center; }",
  chapters: [{ title: "One", html: '<p class="verse">A <span class="thought">lamp</span></p>' }],
});

const wordBook = () =>
  reflowExportBook(
    documentBook(
      '<p class="pt-doc-title">Report</p><table><tbody><tr><td>one</td><td>two</td></tr></tbody></table>',
      { title: "Report", author: "", format: "docx" },
      "empty",
    ),
  );

const pictureBook = (address = 'xlink:href="blob:plate"') =>
  bookOf({
    coverUrl: "blob:cover",
    chapters: [
      { title: "Cover", html: svgPage('xlink:href="blob:cover-page"'), repeatsCover: true },
      { title: "Plate", html: svgPage(address) },
      { title: "Words", html: "<p>Only words.</p>" },
    ],
  });

async function epubFiles(book: ExportBook) {
  const files = unzipSync(await buildEpub(book));
  return { files, text: (name: string) => new TextDecoder().decode(files[`OEBPS/${name}`]) };
}

async function showEpub(book: ExportBook) {
  const { text } = await epubFiles(book);
  const chapter = new DOMParser().parseFromString(text("chapter-1.xhtml"), "application/xhtml+xml");
  document.head.innerHTML = "<style></style>";
  document.querySelector("style")!.textContent = text("style.css");
  document.body.innerHTML = chapter.body.innerHTML;
}

async function showHtml(book: ExportBook) {
  const page = new DOMParser().parseFromString(await buildHtmlDocument(book), "text/html");
  document.head.innerHTML = page.head.innerHTML;
  document.body.innerHTML = page.body.innerHTML;
}

const styleOf = (selector: string) => getComputedStyle(document.querySelector(selector)!);

beforeEach(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = PICTURES[url];
    if (!bytes) throw new TypeError("Failed to fetch");
    return new Response(bytes.slice(), { headers: { "content-type": "image/png" } });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.head.innerHTML = "";
  document.body.innerHTML = "";
});

describe.each([
  ["EPUB", showEpub],
  ["HTML", showHtml],
])("the look of a book exported to %s", (_, show) => {
  it("keeps italics and centred verse made by a class", async () => {
    await show(VERSE);
    expect(styleOf(".thought").fontStyle).toBe("italic");
    expect(styleOf(".verse").textAlign).toBe("center");
  });

  it("keeps the table border and the centred title of a Word document", async () => {
    await show(wordBook());
    expect(styleOf("td").borderTopStyle).toBe("solid");
    expect(styleOf(".pt-doc-title").textAlign).toBe("center");
  });
});

describe("css addresses that die with the session", () => {
  const css =
    '@font-face { font-family: Lamp; src: url("blob:font"); }\n.book-content li { list-style-image: url("blob:dot"); font-style: italic; }';

  it("are left out of the EPUB", async () => {
    const { text } = await epubFiles({ ...VERSE, css });
    expect(text("style.css").trim()).toBe("body li { list-style-image: none; font-style: italic; }");
  });

  it("are left out of the HTML", async () => {
    const html = await buildHtmlDocument({ ...VERSE, css });
    expect(html).not.toContain("blob:");
    expect(html).toContain(".book-content li { list-style-image: none; font-style: italic; }");
  });
});

describe("background pictures, sound and video of a chapter", () => {
  const BACKGROUND = `<div style="color: red; background-image: url(&quot;blob:plate&quot;)">Sea</div>`;
  const withChapter = (html: string, toc: ExportBook["toc"] = []) =>
    bookOf({ toc, chapters: [{ title: "One", html }] });
  const chapterOf = async (book: ExportBook) =>
    (await epubFiles(book)).text("chapter-1.xhtml").replaceAll(' xmlns="http://www.w3.org/1999/xhtml"', "");

  it("puts a picture of a style attribute into the EPUB", async () => {
    const { files, text } = await epubFiles(withChapter(BACKGROUND));
    const page = new DOMParser().parseFromString(text("chapter-1.xhtml"), "application/xhtml+xml");
    expect(page.querySelector("div")!.getAttribute("style")).toBe(
      'color: red; background-image: url("images/image-1.png")',
    );
    expect(Array.from(files["OEBPS/images/image-1.png"]!)).toEqual([0x89, 0x50, 0x4e, 0x47, 2]);
    expect(text("content.opf")).toContain('href="images/image-1.png" media-type="image/png"');
  });

  it("puts a picture of a style attribute into the HTML", async () => {
    await showHtml(withChapter(BACKGROUND));
    expect(document.querySelector("section div")!.getAttribute("style")).toBe(
      `color: red; background-image: url("${PLATE_DATA}")`,
    );
  });

  it.each(["url(blob:plate)", "url( 'blob:plate' )", "URL(blob:plate )"])("reads %s", async (address) => {
    const html = `<p style="background: ${address} no-repeat">Sea</p>`;
    expect(await chapterOf(withChapter(html))).toContain(
      'style="background: url(&quot;images/image-1.png&quot;) no-repeat"',
    );
  });

  it("leaves out a background whose file cannot be read and keeps other addresses", async () => {
    const html =
      '<p style="background: url(blob:gone) red">Sea</p><p style="background: url(https://a.test/b.png)">Sky</p>';
    for (const exported of [await buildHtmlDocument(withChapter(html)), await chapterOf(withChapter(html))]) {
      expect(exported).toContain('<p style="background: none red">Sea</p>');
      expect(exported).toContain('style="background: url(https://a.test/b.png)"');
    }
  });

  const MEDIA = [
    '<p>Before <audio src="blob:song" controls="">no sound</audio> after</p>',
    '<figure><video poster="blob:plate"><source src="blob:film"><track src="blob:words"></video>',
    "<figcaption>The harbour</figcaption></figure>",
  ].join("");

  it.each([
    ["EPUB", chapterOf],
    ["HTML", (book: ExportBook) => buildHtmlDocument(book)],
  ])("leaves sound and video out of the %s and keeps the text around them", async (_, build) => {
    const exported = await build(withChapter(MEDIA));
    expect(exported).not.toMatch(/blob:|<(?:audio|video|source|track)/);
    expect(exported).toContain("<p>Before  after</p>");
    expect(exported).toContain("<figure><figcaption>The harbour</figcaption></figure>");
  });

  it("keeps a video with an address on the internet and its poster", async () => {
    const html =
      '<video poster="blob:plate"><source src="blob:film"><source src="https://a.test/film.mp4"></video>';
    const book = withChapter(html);
    expect(await buildHtmlDocument(book)).toContain(
      `<video poster="${PLATE_DATA}"><source src="https://a.test/film.mp4"></video>`,
    );
    expect(await chapterOf(book)).toMatch(
      /<video[^>]* poster="images\/image-1\.png"><source src="https:\/\/a\.test\/film\.mp4"/,
    );
    expect(await buildHtmlDocument(withChapter(html.replace("blob:plate", "blob:gone")))).toContain(
      "<video><source",
    );
  });

  it("keeps a player that never had an address", async () => {
    const book = withChapter('<audio id="player"></audio>');
    expect(await buildHtmlDocument(book)).toContain('<audio id="player"></audio>');
  });

  it("points a link to a dropped video at its chapter", async () => {
    const book = withChapter('<video id="film" src="blob:film"></video><p>Sea</p>', [
      { label: "Film", chapter: 0, anchor: "film", children: [] },
    ]);
    expect(await buildHtmlDocument(book)).toContain('<a href="#ch-0">Film</a>');
    expect((await epubFiles(book)).text("nav.xhtml")).toContain('<a href="chapter-1.xhtml">Film</a>');
  });
});

it("gives the body of the EPUB the direction the book gave its page", async () => {
  const css = ":where(.book-content > :not([dir])) { direction: rtl }\n.book-content-note { margin: 0px; }";
  const { text } = await epubFiles({ ...VERSE, css });
  expect(text("style.css")).toBe("body { direction: rtl }\n.book-content-note { margin: 0px; }");
});

describe("pictures drawn with an SVG image", () => {
  it.each(['xlink:href="blob:plate"', 'href="blob:plate"'])(
    "are in the EPUB package: %s",
    async (address) => {
      const { files, text } = await epubFiles(pictureBook(address));
      const page = new DOMParser().parseFromString(text("chapter-2.xhtml"), "application/xhtml+xml");
      const image = page.querySelector("image")!;
      expect(image.getAttributeNS("http://www.w3.org/1999/xlink", "href")).toBe("images/image-3.png");
      expect(image.hasAttribute("href")).toBe(false);
      expect(Array.from(files["OEBPS/images/image-3.png"]!)).toEqual([0x89, 0x50, 0x4e, 0x47, 2]);
    },
  );

  it("mark only their chapters as svg in the manifest", async () => {
    const { text } = await epubFiles(pictureBook());
    const opf = new DOMParser().parseFromString(text("content.opf"), "application/xml");
    const marked = Array.from(opf.querySelectorAll("item[properties='svg']"), (item) =>
      item.getAttribute("href"),
    );
    expect(marked).toEqual(["chapter-1.xhtml", "chapter-2.xhtml"]);
  });

  it("are inside the HTML, with the cover only once", async () => {
    const html = await buildHtmlDocument(pictureBook());
    expect(html).not.toContain("blob:");
    expect(html).toContain(`xlink:href="${PLATE_DATA}"`);
    expect(html.split(COVER_DATA)).toHaveLength(2);
  });

  it("leave a contents entry on the dropped cover picture pointing at its chapter", async () => {
    const book = pictureBook();
    book.chapters[0]!.html = book.chapters[0]!.html.replace("<svg", '<svg id="front"');
    const toc = [{ label: "Front", chapter: 0, anchor: "front", children: [] }];
    expect(await buildHtmlDocument({ ...book, toc })).toContain('<a href="#ch-0">Front</a>');
  });

  it("keep the first page of the HTML when the cover cannot be read", async () => {
    const html = await buildHtmlDocument({ ...pictureBook(), coverUrl: "blob:gone" });
    expect(html).toContain(`xlink:href="${COVER_DATA}"`);
  });

  it("go away when their file cannot be read", async () => {
    const lost = pictureBook('xlink:href="blob:gone"');
    expect(await buildHtmlDocument(lost)).not.toContain("blob:");
    expect((await epubFiles(lost)).text("chapter-2.xhtml")).not.toContain("<image");
  });
});

it("the export knows which chapter repeats the cover", () => {
  const book = documentBook(
    "<h1>Front</h1><h1>Story</h1>",
    { title: "T", author: "", format: "docx" },
    "empty",
  );
  book.chapters[0]!.repeatsCover = true;
  expect(reflowExportBook(book).chapters.map((chapter) => chapter.repeatsCover)).toEqual([true, undefined]);
});

it("an exported EPUB opened again scopes its css to the page once", async () => {
  const css = (await epubFiles(VERSE)).text("style.css");
  const selectors = Array.from(css.matchAll(/^(.*) \{/gm), ([, selector]) => selector);
  expect(scopeSelectors(selectors.join(","), ".book-content").inner).toEqual([
    ".book-content .thought",
    ".book-content p.verse",
  ]);
});
