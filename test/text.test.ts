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
    const second = page("a dodnes zůstává čtenářsky živý.");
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
    const text = page(
      "7",
      "První odstavec je tu napsán na dvou řádcích",
      "a pokračuje dál.",
      "",
      "Druhý odstavec je tu taky.",
      "8",
    );
    expect(reflowOcrPages([text])).toBe(
      "První odstavec je tu napsán na dvou řádcích a pokračuje dál.\n\nDruhý odstavec je tu taky.",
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
    const out = reflowOcrPages(["1", text]);
    expect(out.split("\n\n")).toEqual([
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
});
