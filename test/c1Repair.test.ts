import { describe, expect, it } from "vitest";
import { hasC1, pickCodepage, repairC1, repairC1Book } from "../src/book/c1Repair.ts";
import type { ReflowBook } from "../src/book/types.ts";

const KAZDEHO = "ka\u009Edého";
const SPANELSKU = "\u008Apanělsku";

function book(text: string, language?: string): ReflowBook {
  return {
    kind: "reflow",
    format: "mobi",
    title: "Komu zvoní hrana",
    author: "Hemingway",
    language,
    css: "",
    chapters: [{ html: `<p>${text}</p>`, text, title: SPANELSKU }],
    toc: [{ label: SPANELSKU, target: null, children: [{ label: KAZDEHO, target: null, children: [] }] }],
    destroy() {},
  };
}

describe("c1 repair", () => {
  it("finds C1 controls", () => {
    expect(hasC1(KAZDEHO)).toBe(true);
    expect(hasC1("každého")).toBe(false);
  });

  it("reads C1 controls as Windows-1250 letters", () => {
    expect(repairC1(KAZDEHO, "windows-1250")).toBe("každého");
    expect(repairC1(SPANELSKU, "windows-1250")).toBe("Španělsku");
    expect(repairC1("ne\u009Dsem", "windows-1250")).toBe("neťsem");
    expect(repairC1("\u0082Ne", "windows-1250")).toBe("‚Ne");
  });

  it("reads C1 controls as Windows-1252 for western text", () => {
    expect(repairC1("\u0093quoted\u0094", "windows-1252")).toBe("“quoted”");
  });

  it("picks the codepage from the language, then from 1250-only bytes", () => {
    expect(pickCodepage("\u0093a\u0094", "cs")).toBe("windows-1250");
    expect(pickCodepage("\u0093a\u0094", "en")).toBe("windows-1252");
    expect(pickCodepage("ne\u009Dsem", undefined)).toBe("windows-1250");
    expect(pickCodepage("\u0093a\u0094", undefined)).toBe("windows-1252");
  });

  it("repairs chapters, titles and the toc of a Czech book", () => {
    const fixed = repairC1Book(book(KAZDEHO, "cs"));
    expect(fixed.chapters[0]).toEqual({
      html: "<p>každého</p>",
      text: "každého",
      title: "Španělsku",
    });
    expect(fixed.toc[0]?.label).toBe("Španělsku");
    expect(fixed.toc[0]?.children[0]?.label).toBe("každého");
  });

  it("returns a clean book untouched", () => {
    const clean = { ...book("každého", "cs"), toc: [] };
    clean.chapters = [{ html: "<p>x</p>", text: "x", title: "x" }];
    expect(repairC1Book(clean)).toBe(clean);
  });
});
