import { describe, expect, it } from "vitest";
import { findInText, fold, searchUnits } from "../src/search/search.ts";

describe("fold", () => {
  it("lowercases, strips diacritics and collapses whitespace", () => {
    expect(fold("  Žluťoučký\n\n  KŮŇ ").text).toBe("zlutoucky kun ");
  });

  it("maps each folded character back to the source", () => {
    const folded = fold("a  Bé");
    expect(folded.text).toBe("a be");
    expect(folded.starts).toEqual([0, 1, 3, 4]);
    expect(folded.ends).toEqual([1, 2, 4, 5]);
  });
});

describe("findInText", () => {
  it("finds a Persian word typed without its joiner", () => {
    const word = "\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645";
    const typed = "\u0645\u06CC\u062E\u0648\u0627\u0647\u0645";
    expect(findInText(0, `. ${word} .`, typed, 10).map((hit) => hit.match)).toEqual([word]);
  });

  const source = "Alice was beginning to get very tired.\nThe Rabbit said: ALICE!";

  it("finds every match ignoring case and returns source offsets", () => {
    const hits = findInText(3, source, "alice", 10);
    expect(hits.map((hit) => [hit.unit, hit.start, hit.end, hit.match])).toEqual([
      [3, 0, 5, "Alice"],
      [3, 56, 61, "ALICE"],
    ]);
  });

  it("matches across line breaks and accents", () => {
    const hits = findInText(0, "Tired.\n   Thé  rabbit", "tired. the rabbit", 10);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.match).toBe("Tired. Thé rabbit");
  });

  it("gives a snippet around the match", () => {
    const [hit] = findInText(0, source, "rabbit", 10);
    expect(hit!.before).toBe("Alice was beginning to get very tired. The ");
    expect(hit!.after).toBe(" said: ALICE!");
  });

  it("returns nothing for a blank query", () => {
    expect(findInText(0, source, "   ", 10)).toEqual([]);
  });

  it.each([
    ["don't", "I don’t know", "don’t"],
    ["don’t", "I don't know", "don't"],
    ["l'homme", "de lʼhomme", "lʼhomme"],
    ["'tis", "so ‘tis true", "‘tis"],
    ['"hello"', "a “Hello” b", "“Hello”"],
    ["“hello”", 'a "Hello" b', '"Hello"'],
    ['"wort"', "das „Wort“ ist", "„Wort“"],
    ["'wort'", "das ‚Wort‘ ist", "‚Wort‘"],
    ["'tis", "so ‛tis true", "‛tis"],
    ['"hello"', "a ‟Hello” b", "‟Hello”"],
  ])("finds %s in %s", (query, text, match) => {
    expect(findInText(0, text, query, 10).map((hit) => hit.match)).toEqual([match]);
  });

  it.each(["\u00ad", "\u200b", "\u200c", "\u200d", "\u2060", "\ufeff"])(
    "skips a hidden character %j",
    (hidden) => {
      const text = `for ex${hidden}ample here`;
      expect(findInText(0, text, "example", 10).map((hit) => [hit.start, hit.end])).toEqual([[4, 12]]);
      expect(findInText(0, "for example here", `ex${hidden}ample`, 10)[0]!.match).toBe("example");
    },
  );

  it("ignores a space before a hidden character that ends the query", () => {
    expect(findInText(0, "a cat", "cat \u200b", 10).map((hit) => hit.match)).toEqual(["cat"]);
  });

  it.each([
    ["lodz", "w Łódź dziś", "Łódź"],
    ["Łódź", "w Lodz dziś", "Lodz"],
    ["dordevic", "Zoran Đorđević", "Đorđević"],
    ["kobenhavn", "til København nu", "København"],
    ["ångström", "one Angstrom unit", "Angstrom"],
  ])("finds %s in %s", (query, text, match) => {
    expect(findInText(0, text, query, 10).map((hit) => hit.match)).toEqual([match]);
  });

  it("marks an accent that is stored after its letter", () => {
    expect(findInText(0, "a cafe\u0301 b", "cafe", 10)[0]!.match).toBe("cafe\u0301");
  });

  it("marks hits after one and after several emoji exactly", () => {
    const hits = findInText(0, "🐢 turtle 🐢🐢🐢 turtle le sang", "turtle", 10);
    expect(hits.map((hit) => [hit.start, hit.end, hit.match])).toEqual([
      [3, 9, "turtle"],
      [17, 23, "turtle"],
    ]);
  });

  it("marks a hit at the end of a chapter with emoji", () => {
    const [hit] = findInText(0, "🐢🐢 the last turtle", "turtle", 10);
    expect([hit!.start, hit!.end, hit!.match, hit!.after]).toEqual([14, 20, "turtle", ""]);
  });

  it("finds an emoji itself", () => {
    expect(findInText(0, "a 🐇🐢 b", "🐢", 10).map((hit) => [hit.start, hit.end])).toEqual([[4, 6]]);
  });

  it("stops at the limit", () => {
    expect(findInText(0, "aaaa", "a", 2)).toHaveLength(2);
  });
});

describe("searchUnits", () => {
  it("searches units in order up to the limit", async () => {
    const texts = ["one cat", "no match", "cat cat"];
    const hits = await searchUnits(texts.length, (unit) => texts[unit]!, "cat", 2);
    expect(hits.map((hit) => [hit.unit, hit.start])).toEqual([
      [0, 4],
      [2, 0],
    ]);
  });

  it("keeps the hits of the other units when one cannot be read", async () => {
    const textOf = (unit: number) =>
      unit === 1 ? Promise.reject(new Error("damaged page")) : Promise.resolve("a cat");
    const hits = await searchUnits(3, textOf, "cat");
    expect(hits.map((hit) => hit.unit)).toEqual([0, 2]);
  });
});
