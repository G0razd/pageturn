import { describe, expect, it } from "vitest";
import {
  decodeText,
  escapeHtml,
  naturalCompare,
  reflowOcrPages,
  sectionHtml,
  splitText,
} from "../src/book/text.ts";

describe("escapeHtml", () => {
  it("escapes markup and quotes", () => {
    expect(escapeHtml(`<a href="x">Tom & 'Jerry'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;",
    );
  });
});

describe("naturalCompare", () => {
  it("sorts numbers inside names by value", () => {
    expect(["p10.png", "p2.png", "p1.png"].sort(naturalCompare)).toEqual(["p1.png", "p2.png", "p10.png"]);
  });
});

describe("decodeText", () => {
  it("decodes UTF-8 and strips the byte order mark", () => {
    expect(decodeText(new TextEncoder().encode("\uFEFFpříliš"))).toBe("příliš");
  });

  it("falls back to windows-1252 for invalid UTF-8", () => {
    expect(decodeText(Uint8Array.from([0x63, 0x61, 0x66, 0xe9]))).toBe("café");
  });

  it("picks windows-1250 when the bytes look Czech", () => {
    const bytes = Uint8Array.from([
      0x70, 0xf8, 0xed, 0x6c, 0x69, 0x9a, 0x20, 0x9e, 0x6c, 0x75, 0x9d, 0x6f, 0x75, 0xe8, 0x6b, 0xfd,
    ]);
    expect(decodeText(bytes)).toBe("příliš žluťoučký");
  });
});

describe("splitText", () => {
  it("splits on chapter, roman numeral and markdown headings", () => {
    const text =
      "Intro line\n\nChapter 1\n\nOne.\n\nKAPITOLA 2: Dvě\n\nTwo.\n\nIV\n\nFour.\n\n## Five\n\nFive.";
    expect(splitText(text).map((section) => [section.title, section.blocks])).toEqual([
      [null, ["Intro line"]],
      ["Chapter 1", ["One."]],
      ["KAPITOLA 2: Dvě", ["Two."]],
      ["IV", ["Four."]],
      ["Five", ["Five."]],
    ]);
  });

  it("drops an empty preface", () => {
    expect(splitText("\n\nChapter 1\n\nBody").map((section) => section.title)).toEqual(["Chapter 1"]);
  });

  it("chunks headingless text at paragraph boundaries", () => {
    const text = ["aaaa aaaa", "bbbb bbbb", "cccc cccc"].join("\n\n");
    expect(splitText(text, 20).map((section) => section.blocks)).toEqual([
      ["aaaa aaaa", "bbbb bbbb"],
      ["cccc cccc"],
    ]);
  });

  it("splits a single oversized paragraph by lines", () => {
    expect(splitText("aaaa\nbbbb\ncccc", 9).map((section) => section.blocks)).toEqual([
      ["aaaa\nbbbb"],
      ["cccc"],
    ]);
  });

  it("returns nothing for blank text", () => {
    expect(splitText(" \n\n ")).toEqual([]);
  });

  it("does not treat a long sentence starting with Chapter as a heading", () => {
    const line = `Chapter 1 ${"was a very long sentence ".repeat(4)}`;
    expect(splitText(`${line}\n\nBody`).map((section) => section.title)).toEqual([null]);
  });
});

describe("sectionHtml", () => {
  it("escapes text, keeps short-line blocks as lines and joins prose lines", () => {
    const html = sectionHtml({
      title: "A & B",
      blocks: ["Roses <red>\nViolets blue", `${"word ".repeat(15).trim()}\n${"more ".repeat(10).trim()}`],
    });
    expect(html).toBe(
      `<h2>A &amp; B</h2><p>Roses &lt;red&gt;<br>Violets blue</p><p>${"word ".repeat(15)}${"more ".repeat(9)}more</p>`,
    );
  });
});

describe("reflowOcrPages", () => {
  const page = (...lines: string[]) => lines.join("\n");

  it("joins wrapped lines, de-hyphenates and carries paragraphs over pages", () => {
    const first = page(
      "Mezi výraznými osobnostmi světové pró-",
      "zy patří americký novinář a romano-",
      "pisec, který ovlivnil celé generace",
      "42",
    );
    const second = page("a dodnes zůstává čtenářsky živý.", "43");
    expect(reflowOcrPages([first, second])).toBe(
      "Mezi výraznými osobnostmi světové prózy patří americký novinář a romanopisec, který ovlivnil celé generace a dodnes zůstává čtenářsky živý.",
    );
  });

  it("keeps the hyphen before a capital letter", () => {
    expect(reflowOcrPages([page("Jihoafrická repub-", "Praha je dlouhé dlouhé město")])).toBe(
      "Jihoafrická repub- Praha je dlouhé dlouhé město",
    );
  });

  it("starts a paragraph after a short sentence-ending line and before dialogue", () => {
    const text = page(
      "Byla to dlouhá cesta přes hory a doliny a on šel",
      "dál a dál bez odpočinku až dorazil.",
      "Krátká věta.",
      "Pak se zastavil u řeky a díval se na vodu dlouho",
      "– Kdo je tam? zeptal se.",
      "„Já,“ odpověděl hlas.",
    );
    expect(reflowOcrPages([text]).split("\n\n")).toEqual([
      "Byla to dlouhá cesta přes hory a doliny a on šel dál a dál bez odpočinku až dorazil. Krátká věta.",
      "Pak se zastavil u řeky a díval se na vodu dlouho",
      "– Kdo je tam? zeptal se.",
      "„Já,“ odpověděl hlas.",
    ]);
  });

  it("breaks on blank lines and drops page numbers at page edges only", () => {
    const first = page(
      "7",
      "První odstavec je tu napsán na dvou řádcích",
      "a pokračuje dál.",
      "",
      "Druhý odstavec má rok",
      "1914",
      "uprostřed stránky.",
    );
    expect(reflowOcrPages([first, page("8", "– A třetí je tady.")])).toBe(
      "První odstavec je tu napsán na dvou řádcích a pokračuje dál.\n\nDruhý odstavec má rok 1914 uprostřed stránky.\n\n– A třetí je tady.",
    );
  });

  it("turns a bare number on its own lines into a chapter heading", () => {
    const text = page(
      "Text před kapitolou je dost dlouhý řádek.",
      "",
      "12",
      "",
      "Text po kapitole je dost dlouhý řádek.",
    );
    const out = reflowOcrPages([page("Úvod.", "", "1"), page(text, "2")]);
    expect(out.split("\n\n")).toEqual([
      "Úvod.",
      "Text před kapitolou je dost dlouhý řádek.",
      "# 12",
      "Text po kapitole je dost dlouhý řádek.",
    ]);
    expect(splitText(out).map((section) => section.title)).toEqual([null, "12"]);
  });

  it("keeps Kapitola and roman numeral lines as their own paragraph", () => {
    const out = reflowOcrPages([
      page("Konec předchozí věty je tady dlouhý", "Kapitola 3", "Začátek nové kapitoly je tady dlouhý"),
    ]);
    expect(out.split("\n\n")).toEqual([
      "Konec předchozí věty je tady dlouhý",
      "Kapitola 3",
      "Začátek nové kapitoly je tady dlouhý",
    ]);
  });

  it("keeps years that stand alone on the last line of a page", () => {
    expect(reflowOcrPages(["It was in the spring of\n1914", "that the war began."])).toBe(
      "It was in the spring of 1914 that the war began.",
    );
    const numbered = [
      page("11", "It was in the spring of", "1914"),
      page("12", "and then in the spring of", "1915"),
      page("13", "that the war went on."),
    ];
    expect(reflowOcrPages(numbered)).toBe(
      "It was in the spring of 1914 and then in the spring of 1915 that the war went on.",
    );
  });

  it("keeps a chapter number above the text of a page with its own number", () => {
    const pages = [
      page("The rain went on and on", "11"),
      page("3", "", "The rain stopped at last", "12"),
      page("and the sun came out.", "13"),
    ];
    expect(reflowOcrPages(pages)).toBe(
      "The rain went on and on 3\n\nThe rain stopped at last and the sun came out.",
    );
  });

  it("drops page numbers in files with empty lines at the edges, Windows or old Mac line ends", () => {
    const pages = ["The rain went on.\r\n\r\n11\r\n\r\n", "\r\n\r\nThe rain stopped.\r\n12\r\n"];
    expect(reflowOcrPages(pages)).toBe("The rain went on.\n\nThe rain stopped.");
    expect(reflowOcrPages(["The rain went on\r11", "and on.\r12"])).toBe("The rain went on and on.");
  });

  it("carries a sentence over the line breaks at the end of a file", () => {
    for (const end of ["\n", "\r\n", "\n\n\n"])
      expect(
        reflowOcrPages([
          `It was in the spring of${end}`,
          `the year that the lan-${end}`,
          `tern burned.${end}`,
        ]),
      ).toBe("It was in the spring of the year that the lantern burned.");
    expect(reflowOcrPages(["It was in the spring of\n\n11\n", "\nthe year.\n\n12\n"])).toBe(
      "It was in the spring of the year.",
    );
  });

  it("carries a sentence over an abbreviation at the end of a file", () => {
    expect(reflowOcrPages(["It was the book of J. Novák, Ph.D.\n", "who came in the spring.\n"])).toBe(
      "It was the book of J. Novák, Ph.D. who came in the spring.",
    );
  });

  it("ends a paragraph with a finished sentence at the end of a file", () => {
    expect(reflowOcrPages(["The rain went on and on.\n", "Then the rain stopped.\n"])).toBe(
      "The rain went on and on.\n\nThen the rain stopped.",
    );
    expect(reflowOcrPages(["‘The rain went on and on.’\n", "Then the rain stopped.\n"])).toBe(
      "‘The rain went on and on.’\n\nThen the rain stopped.",
    );
  });

  it("splits at an empty line inside a page whose sentence runs on", () => {
    expect(reflowOcrPages(["The rain went on\n\nIt was in the spring of\n", "the year.\n"])).toBe(
      "The rain went on\n\nIt was in the spring of the year.",
    );
  });

  it("keeps a title and a footer at the edge of a file apart from the text", () => {
    const line = "The rain went on and on until the spring of";
    const pages = (first: string, second: string) =>
      reflowOcrPages([`${line}\n${first}`, second]).split("\n\n");
    expect(pages("The Lantern\n", `${line}\n`)).toEqual([`${line} The Lantern`, line]);
    expect(pages("\nThe Lantern\n", `the year and ${line}\n`)).toEqual([
      line,
      "The Lantern",
      `the year and ${line}`,
    ]);
    expect(pages("", `The Lantern\n\n${line}\n`)).toEqual([line, "The Lantern", line]);
    expect(pages("", `12\n\n${line}\n`)).toEqual([line, "# 12", line]);
  });

  it("keeps a running head in capitals at the edge of a file apart from the sentence", () => {
    const line = "The rain went on and on until the spring of";
    const head = "THE ADVENTURE OF THE BLUE LANTERN 155";
    expect(reflowOcrPages([`${line}\n`, `${head}\n\n${line}\n`])).toBe(`${line}\n\n${head}\n\n${line}`);
    expect(reflowOcrPages([`${line}\n\n${head}\n`, `the year.\n`])).toBe(`${line}\n\n${head}\n\nthe year.`);
  });

  it("carries a sentence on over a year on the last line of a file", () => {
    expect(reflowOcrPages(["It was in the spring of\n1914\n", "that the war began.\n"])).toBe(
      "It was in the spring of 1914 that the war began.",
    );
  });

  it("carries a sentence on to a name at the start of the next file", () => {
    const line = "The rain went on and on until the spring of";
    expect(reflowOcrPages([`${line}\n`, `Prague\n${line}\n`])).toBe(`${line} Prague ${line}`);
  });

  it("joins a sentence over an empty page", () => {
    expect(reflowOcrPages(["The rain went on", " \n\n", "and on."])).toBe("The rain went on and on.");
  });

  it("drops a preface's small Roman page numbers and keeps Roman chapter headings", () => {
    expect(reflowOcrPages(["The rain went on\nv", "and on.\nvi"])).toBe("The rain went on and on.");
    expect(reflowOcrPages(["I\nThe rain went on.", "II\nThe rain stopped."])).toBe(
      "I\n\nThe rain went on.\n\nII\n\nThe rain stopped.",
    );
  });

  it("drops both page numbers of files that hold two pages each", () => {
    const pages = [
      page("12", "The rain went on", "13"),
      page("14", "and on until the spring of", "1914", "and then", "15"),
      page("16", "it stopped.", "17"),
    ];
    expect(reflowOcrPages(pages)).toBe(
      "The rain went on and on until the spring of 1914 and then it stopped.",
    );
  });

  it("keeps the numbers of chapters that have a file each", () => {
    const chapter = (number: string) => `${number}\n\n${"The rain went on. ".repeat(600)}\n`;
    const text = reflowOcrPages([chapter("1"), chapter("2"), chapter("3")]);
    expect(text.split("\n\n").filter((block) => block.startsWith("#"))).toEqual(["# 1", "# 2", "# 3"]);
  });
});
