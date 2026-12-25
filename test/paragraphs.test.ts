import { describe, expect, it } from "vitest";
import { separateParagraphs } from "../src/book/paragraphs.ts";
import { splitText } from "../src/book/text.ts";

const blocksOf = (...lines: string[]) => splitText(lines.join("\n")).flatMap((section) => section.blocks);
const words = (word: string, count: number) => Array.from({ length: count }, () => word).join(" ");

const LONG = words("dlouhá", 40);
const FULL = "Byla to dlouhá cesta přes hory a doliny a on šel pořád dál a dál bez";
const REST = "odpočinku, až večer konečně dorazil k řece a tam se zastavil na noc.";

describe("a text with one paragraph per line", () => {
  it("opens with one paragraph per line, long and short", () => {
    expect(blocksOf(LONG, "„Kdo je tam?“", LONG, "„Já.“")).toEqual([LONG, "„Kdo je tam?“", LONG, "„Já.“"]);
  });

  it("knows lines of moderate length by how much they vary", () => {
    const medium = words("věta", 28);
    expect(blocksOf(medium, "Ano.", "Ne.", "Možná.", medium)).toEqual([
      medium,
      "Ano.",
      "Ne.",
      "Možná.",
      medium,
    ]);
  });

  it("counts a Chinese character as two", () => {
    const chinese = "漢".repeat(90);
    expect(blocksOf(chinese, chinese, chinese)).toEqual([chinese, chinese, chinese]);
  });

  it("keeps verse between blank lines together", () => {
    expect(blocksOf(LONG, LONG, LONG, LONG, LONG, LONG, "", "Roses are red", "Violets are blue")).toEqual([
      LONG,
      LONG,
      LONG,
      LONG,
      LONG,
      LONG,
      "Roses are red\nViolets are blue",
    ]);
  });
});

describe("a wrapped text with indented paragraphs", () => {
  it("starts a paragraph at each indent", () => {
    const lines = [`    ${FULL}`, REST, "\t„Kdo je tam?“", `    ${FULL}`, FULL, REST];
    expect(blocksOf(...lines)).toEqual([`${FULL}\n${REST}`, "„Kdo je tam?“", `${FULL}\n${FULL}\n${REST}`]);
  });

  it("measures the indent from the margin of the whole text", () => {
    const lines = [`     ${FULL}`, `   ${REST}`, `     ${FULL}`, `   ${REST}`];
    expect(blocksOf(...lines)).toEqual([`${FULL}\n   ${REST}`, `${FULL}\n   ${REST}`]);
  });

  it("does not take one stray space for an indent", () => {
    expect(blocksOf(FULL, ` ${FULL}`, REST)).toEqual([`${FULL}\n ${FULL}\n${REST}`]);
  });
});

describe("a wrapped text with blank lines", () => {
  it("is left as it is, also with an indented line inside a paragraph", () => {
    const lines = [FULL, REST, "", FULL, `    ${FULL}`, REST, "", "  Roses are red", "    Violets are blue"];
    expect(separateParagraphs(lines)).toEqual(lines);
  });

  it("is left as it is when its lines are wide", () => {
    const wide = words("slovo", 23);
    const lines = [wide, wide, wide, wide, wide, "konec.", "", wide, wide, wide];
    expect(separateParagraphs(lines)).toEqual(lines);
  });
});
