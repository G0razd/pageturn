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
});
