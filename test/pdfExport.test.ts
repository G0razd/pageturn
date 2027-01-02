// @vitest-environment jsdom
import { strFromU8, unzipSync } from "fflate";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { openBook } from "../src/book/open.ts";
import type { Book, PagedBook, ReflowBook } from "../src/book/types.ts";
import { copyAllText, downloadBlob } from "../src/export/download.ts";
import type { ExportFormat } from "../src/export/formats.ts";
import { pageParagraphs } from "../src/export/pageParagraphs.ts";
import { runExport } from "../src/export/runExport.ts";
import { setActiveLocale } from "../src/i18n/translate.ts";
import { pdfFile, prepareNodePdf, type PdfFileLine } from "./pdfFile.ts";
import { MESSAGES } from "../src/i18n/messages/all.ts";
import { registerMessages } from "../src/i18n/messages/index.ts";

registerMessages(MESSAGES);

vi.mock("../src/export/download.ts", () => ({ copyAllText: vi.fn(), downloadBlob: vi.fn() }));

beforeAll(prepareNodePdf);

beforeEach(() => {
  setActiveLocale("en");
  vi.clearAllMocks();
});

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

const savedBytes = () => bytesOf(vi.mocked(downloadBlob).mock.calls[0]![0]);

async function saved(book: Book, format: ExportFormat): Promise<string> {
  await runExport(book, format);
  return new TextDecoder().decode(await savedBytes());
}

const paragraphs = (...pages: string[][]) =>
  pageParagraphs(pages.map((lines) => lines.join("\n"))).map(({ text }) => text);

const NOVEL = [
  [
    "The lamp in the harbour house burned until the morning, and",
    "nobody on the quay could say who had lit it. It was an exam-",
    "ple of the well-known stubbornness of the keeper.",
    "He slept.",
    "The next day the boats went out as if nothing had happened",
    "at all, and the oldest of the fishermen looked back at the",
    "1",
  ],
  [
    "tower only once before the fog closed over the water behind",
    "them.",
    "Nobody spoke of it again for as long as the summer lasted.",
    "2",
  ],
];

const NOVEL_PARAGRAPHS = [
  "The lamp in the harbour house burned until the morning, and nobody on the quay could say who had lit it. It was an example of the well-known stubbornness of the keeper.",
  "He slept.",
  "The next day the boats went out as if nothing had happened at all, and the oldest of the fishermen looked back at the tower only once before the fog closed over the water behind them.",
  "Nobody spoke of it again for as long as the summer lasted.",
];

describe("the text of a PDF", () => {
  it("has the paragraphs of the book in every text format", async () => {
    const book = await openBook(pdfFile(NOVEL), "harbour.pdf");
    const text = NOVEL_PARAGRAPHS.join("\n\n");
    expect(await saved(book, "txt")).toBe(`harbour\n\n${text}`);
    vi.clearAllMocks();
    expect(await saved(book, "md")).toBe(`# harbour\n\n${text}\n`);
    vi.clearAllMocks();
    const html = NOVEL_PARAGRAPHS.map((paragraph) => `<p>${paragraph}</p>`).join("\n");
    expect(await saved(book, "html")).toContain(html);
    vi.clearAllMocks();
    await runExport(book, "epub");
    const chapter = strFromU8(unzipSync(await savedBytes())["OEBPS/chapter-1.xhtml"]!);
    expect(chapter.match(/<p[ >]/g)).toHaveLength(4);
    expect(chapter).toContain(NOVEL_PARAGRAPHS[2]);
    await runExport(book, "copy");
    expect(copyAllText).toHaveBeenCalledWith(`harbour\n\n${text}`);
  });
});

describe("sixty paragraphs of a PDF", () => {
  const WORDS =
    "the keeper of harbour lamp went down to sea and nobody saw him before morning when boats came back with fish".split(
      " ",
    );
  const WIDTH = 60;

  const PARAGRAPHS = Array.from({ length: 60 }, (_, paragraph) => {
    const count = 24 + ((paragraph * 7) % 31);
    const words = Array.from(
      { length: count },
      (_, word) => WORDS[(paragraph * 5 + word * (1 + (paragraph % 3))) % WORDS.length]!,
    );
    return `Then ${words.join(" ")}.`;
  });

  function wrapped(text: string): string[] {
    const lines = [""];
    for (const word of text.split(" ")) {
      const last = lines[lines.length - 1]!;
      if (last && `${last} ${word}`.length > WIDTH) lines.push(word);
      else lines[lines.length - 1] = last ? `${last} ${word}` : word;
    }
    return lines;
  }

  async function exportedParagraphs(first: Omit<PdfFileLine, "text">): Promise<string[]> {
    const lines = PARAGRAPHS.flatMap((paragraph) =>
      wrapped(paragraph).map((text, index): PdfFileLine => (index ? { text } : { text, ...first })),
    );
    const pages: PdfFileLine[][] = [];
    for (let start = 0; start < lines.length; start += 30)
      pages.push([...lines.slice(start, start + 30), { text: String(pages.length + 1), gap: 20 }]);
    const text = await saved(await openBook(pdfFile(pages), "sixty.pdf"), "txt");
    return text.split("\n\n").slice(1);
  }

  it("come out one by one when their first line is indented", async () => {
    expect(await exportedParagraphs({ indent: 18 })).toEqual(PARAGRAPHS);
  });

  it("come out one by one when there is a gap above them", async () => {
    expect(await exportedParagraphs({ gap: 8 })).toEqual(PARAGRAPHS);
  });

  it("lose no word when nothing marks them", async () => {
    const found = await exportedParagraphs({});
    expect(found.join(" ")).toBe(PARAGRAPHS.join(" "));
    expect(found).toHaveLength(49);
  });
});

it("the search text of a PDF has no blank line where a paragraph starts", async () => {
  const pages = [["One line of the text.", { text: "Another line.", indent: 18 }, "And one more line."]];
  const book = (await openBook(pdfFile(pages), "lines.pdf")) as PagedBook;
  expect(await book.pageText(0)).toBe("One line of the text.\nAnother line.\nAnd one more line.");
  expect(await book.paragraphText!(0)).toBe("One line of the text.\n\nAnother line.\nAnd one more line.");
});

describe("pageParagraphs", () => {
  it("keeps hyphens inside a line, dashes at its end and hyphens before a capital", () => {
    expect(
      paragraphs(["a well-known man who said --", "and then again -", "that Anglo-", "Saxon is old"]),
    ).toEqual(["a well-known man who said -- and then again - that Anglo- Saxon is old"]);
  });

  it("starts a paragraph after a short line and at a finished sentence on a page edge", () => {
    expect(
      paragraphs(
        [
          "The Harbour",
          "A line that is as long as all of the others",
          "a line that ends its sentence on the edge.",
        ],
        ["Another page starts with a sentence of its own"],
      ),
    ).toEqual([
      "The Harbour",
      "A line that is as long as all of the others a line that ends its sentence on the edge.",
      "Another page starts with a sentence of its own",
    ]);
  });

  it("starts a paragraph after a finished sentence only when the next word had room on its line", () => {
    const rest = [
      "and this one is there to give the page a full line",
      "and so is this one, which has the same full length",
    ];
    expect(paragraphs([...rest, "until the end of the sentence came.", "So it began again."])).toEqual([
      `${rest.join(" ")} until the end of the sentence came.`,
      "So it began again.",
    ]);
    expect(
      paragraphs([...rest, "until the end of the sentence came.", "Notwithstanding that it began."]),
    ).toEqual([`${rest.join(" ")} until the end of the sentence came. Notwithstanding that it began.`]);
  });

  it("starts a paragraph at a quote or dash only when the line before it is finished", () => {
    expect(
      paragraphs([
        "The keeper looked at the water and said that",
        "\u201CNo\u201D is an answer. Then he went away again.",
        "\u201CWhere are you going?\u201D asked the boy at once.",
      ]),
    ).toEqual([
      "The keeper looked at the water and said that \u201CNo\u201D is an answer. Then he went away again.",
      "\u201CWhere are you going?\u201D asked the boy at once.",
    ]);
  });

  it("keeps a chapter line apart but not a mention of a chapter inside a sentence", () => {
    expect(
      paragraphs([
        "This was told at length to the reader in",
        "Chapter 3 of this book, which is long.",
        "Chapter 4",
        "Here begins the next part of the story.",
      ]),
    ).toEqual([
      "This was told at length to the reader in Chapter 3 of this book, which is long.",
      "Chapter 4",
      "Here begins the next part of the story.",
    ]);
  });

  it("carries a sentence over a page of pictures", () => {
    expect(paragraphs(["The road went on"], [""], ["past the mill."])).toEqual([
      "The road went on past the mill.",
    ]);
  });

  it("keeps running headers and footers whole and out of the sentences they interrupt", () => {
    expect(
      paragraphs(
        ["4 THE OLD TOWN", "The rain fell for a week, and it was an exam-", "Harbour Press", "4"],
        ["Ann Author", "ple of the weather that nobody", "Harbour Press", "5"],
        ["6 THE OLD TOWN", "had seen before.", "Harbour Press", "6"],
        ["Ann Author", "Harbour Press", "7"],
      ),
    ).toEqual([
      "4 THE OLD TOWN",
      "The rain fell for a week, and it was an example of the weather that nobody had seen before.",
      "Harbour Press",
      "Ann Author",
      "Harbour Press",
      "6 THE OLD TOWN",
      "Harbour Press",
      "Ann Author",
      "Harbour Press",
    ]);
  });

  it("leaves a repeated line of the text in its sentence", () => {
    const line = "and the rain went on over the town and the sea";
    expect(paragraphs([line, "as before"], ["it was"], ["not cold"], [line, "until May."])).toEqual([
      `${line} as before it was not cold ${line} until May.`,
    ]);
    expect(paragraphs(["Title", line, "as before"], ["Other", line, "until May."])).toEqual([
      `Title ${line} as before Other ${line} until May.`,
    ]);
  });

  it("knows where the text of each page starts inside a paragraph", () => {
    expect(pageParagraphs(["exam-", "ple one", "and two\nmore lines"])).toEqual([
      {
        text: "example one and two more lines",
        page: 0,
        pageStarts: [
          { page: 0, offset: 0 },
          { page: 1, offset: 4 },
          { page: 2, offset: 12 },
        ],
      },
    ]);
  });

  it("finds a page that holds nothing but its header", () => {
    const found = pageParagraphs(["Plates\none line and", "Plates", "Plates\nthe next line."]);
    expect(found.map(({ text, pageStarts }) => [text, pageStarts])).toEqual([
      ["Plates", []],
      [
        "one line and the next line.",
        [
          { page: 0, offset: 0 },
          { page: 2, offset: 13 },
        ],
      ],
      ["Plates", [{ page: 1, offset: 0 }]],
      ["Plates", []],
    ]);
  });

  it("drops Roman page numbers but not a lone numeral", () => {
    expect(
      paragraphs(
        ["the rain and", "viii"],
        ["the wind and", "- ix -"],
        ["the sea and", "X"],
        ["the end.", "xi"],
      ),
    ).toEqual(["the rain and the wind and the sea and the end."]);
    expect(paragraphs(["XIV", "Text of a chapter."], ["Text of a page."])).toEqual([
      "XIV",
      "Text of a chapter.",
      "Text of a page.",
    ]);
  });

  it("drops only numbers that count the pages", () => {
    expect(paragraphs(["- 7 -", "one line and"], ["8", "the next line"])).toEqual([
      "one line and the next line",
    ]);
    expect(paragraphs(["12", "Text of a chapter."], ["Text of a page."])).toEqual([
      "12",
      "Text of a chapter.",
      "Text of a page.",
    ]);
    expect(paragraphs(["We left the house at number", "12"], ["when it began."])).toEqual([
      "We left the house at number 12 when it began.",
    ]);
  });
});

describe("the contents list of a PDF export", () => {
  const LONG = "words that fill the whole width of this line";
  const pages = Array.from({ length: 41 }, (_, index) => [`Page ${index + 1} ${LONG} to its end.`]);
  pages[19] = ["Page 20 has a sentence that goes on over the edge"];
  pages[20] = ["of page 21 and goes on there for one more line", "until here.", `Second ${LONG} to its end.`];
  pages[39] = ["Page 40 has a sentence that goes on over the edge"];
  pages[40] = ["of page 41 and ends the book."];
  const outline: [string, number][] = [
    ["Joined", 21],
    ["Plain", 22],
    ["Last", 41],
  ];

  it("opens the text of the page also where a paragraph runs over a chapter edge", async () => {
    const book = await openBook(pdfFile(pages, outline), "long.pdf");
    await runExport(book, "epub");
    const files = unzipSync(await savedBytes());
    const nav = strFromU8(files["OEBPS/nav.xhtml"]!);
    expect(nav).toContain('<a href="chapter-1.xhtml#page-21">Joined</a>');
    expect(nav).toContain('<a href="chapter-2.xhtml#page-22">Plain</a>');
    expect(nav).toContain('<a href="chapter-2.xhtml#page-41">Last</a>');
    const first = strFromU8(files["OEBPS/chapter-1.xhtml"]!);
    expect(first).toMatch(/over the edge <a [^>]*id="page-21"[^>]*(?:\/>|><\/a>)of page 21/);
    expect(strFromU8(files["OEBPS/chapter-2.xhtml"]!)).toContain("Second words");
  });

  it("names the pages of a chapter that takes in the end of the book", async () => {
    const book = await openBook(pdfFile(pages), "long.pdf");
    await runExport(book, "epub");
    const nav = strFromU8(unzipSync(await savedBytes())["OEBPS/nav.xhtml"]!);
    expect(nav.match(/\d+-\d+(?=<\/a>)/g)).toEqual(["1-20", "21-41"]);
  });
});

describe("a file without text", () => {
  const NO_TEXT = "This file holds only pictures, so there is no text to export.";
  const comic = {
    kind: "reflow",
    format: "cbz",
    title: "Comic",
    author: "",
    css: "",
    toc: [],
    chapters: [{ title: "page-01", text: "", html: '<img src="data:image/png;base64,AA==" alt="page-01">' }],
  } as unknown as ReflowBook;

  it.each(["copy", "txt", "md", "html", "epub"] as const)("does not save a scan as %s", async (format) => {
    const scan = await openBook(pdfFile([[], []]), "scan.pdf");
    await expect(runExport(scan, format)).rejects.toThrow(NO_TEXT);
    await expect(runExport({ ...(scan as PagedBook), format: "djvu" }, format)).rejects.toThrow(NO_TEXT);
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(copyAllText).not.toHaveBeenCalled();
  });

  it("says so in the reader's language", async () => {
    setActiveLocale("cs");
    const scan = await openBook(pdfFile([[]]), "scan.pdf");
    await expect(runExport(scan, "txt")).rejects.toThrow("Soubor obsahuje jen obrázky");
  });

  it("saves a book with text on some pages and the original of a scan", async () => {
    const book = await openBook(pdfFile([[], ["Only here."], []]), "mixed.pdf");
    expect(await saved(book, "txt")).toBe("mixed\n\nOnly here.");
    vi.clearAllMocks();
    const scan = await openBook(pdfFile([[]]), "scan.pdf");
    await runExport(scan, "pdf-original", { originalFile: new Blob(["pdf"]) });
    expect(downloadBlob).toHaveBeenCalledOnce();
  });

  it.each(["copy", "txt", "md"] as const)("does not save a comic as %s", async (format) => {
    await expect(runExport(comic, format)).rejects.toThrow(NO_TEXT);
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(copyAllText).not.toHaveBeenCalled();
  });

  it("still saves a comic as a web page", async () => {
    expect(await saved(comic, "html")).toContain('alt="page-01"');
  });
});
