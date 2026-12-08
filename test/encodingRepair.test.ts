import { describe, expect, it } from "vitest";
import {
  applyEncodingRepair,
  detectEncodingRepair,
  repairBookEncoding,
  repairUtf8,
} from "../src/book/encodingRepair.ts";
import type { ReflowBook } from "../src/book/types.ts";

const utf8ReadAs1252 = (text: string) =>
  new TextDecoder("windows-1252").decode(new TextEncoder().encode(text));

const NBSP = String.fromCharCode(0xa0);
const CZECH = "Příliš žluťoučký kůň úpěl ďábelské ódy a Čech řekl, že je to věčná píseň.";
const CZECH_1250 = "Pøeèetl jsem øadu èeských knih a pøíbìhù, které mì bavily.";
const FRENCH =
  "Il était très tôt à la gare, où la fenêtre s'ouvrait sur un château. Après le déjeuner, ils sont allés voir leur frère près de la rivière.";
const DANISH =
  "Han gik over broen til søen, hvor børnene legede på græsset. Kødet var færdigt, og øllet stod på bordet ved siden af den røde dør.";
const RUSSIAN_1251 = "ïðèâåò ìèð, ýòî ïðîâåðêà ";
const RUSSIAN_KOI8 = "ÐÒÉ×ÅÔ ÍÉÒ, ÜÔÏ ÐÒÏ×ÅÒËÁ ";

function book(text: string, language?: string, title = "Kniha"): ReflowBook {
  return {
    kind: "reflow",
    format: "epub",
    title,
    author: "Autor",
    language,
    css: "",
    chapters: [{ html: `<p>${text}</p>`, text, title }],
    toc: [{ label: title, target: null, children: [] }],
    destroy() {},
  };
}

describe("utf8 read as windows-1252", () => {
  it("turns each misread sequence back into its letter", () => {
    expect(repairUtf8(`Ã©tÃ© Ã${NBSP}Paris`)).toBe("été àParis");
    expect(repairUtf8("Å¾luÅ¥ouÄkÃ½")).toBe("žluťouÄký");
    expect(repairUtf8(utf8ReadAs1252(CZECH))).toBe(CZECH);
    expect(repairUtf8(utf8ReadAs1252("“quotes” — €5"))).toBe("“quotes” — €5");
  });

  it("leaves characters that do not form valid UTF-8", () => {
    expect(repairUtf8("Ã la carte")).toBe("Ã la carte");
    expect(repairUtf8("ÂA and Ã")).toBe("ÂA and Ã");
    expect(repairUtf8(FRENCH)).toBe(FRENCH);
    expect(repairUtf8("à€€")).toBe("à€€");
  });

  it("is confident when misread sequences dominate", () => {
    expect(detectEncodingRepair(utf8ReadAs1252(CZECH), "cs")).toEqual({ repair: "utf8", confident: true });
  });

  it("only offers the fix for one or two sequences", () => {
    expect(detectEncodingRepair("Café: CafÃ©", "en")).toEqual({ repair: "utf8", confident: false });
  });

  it("only offers the fix when correct letters outnumber the sequences", () => {
    expect(detectEncodingRepair(`${CZECH} Ã© Ã¡ Ã­`, "cs")).toEqual({ repair: "utf8", confident: false });
  });
});

describe("other code pages read as windows-1252", () => {
  it("rereads the text in the given code page", () => {
    expect(applyEncodingRepair(CZECH_1250, "windows-1250")).toBe(
      "Přečetl jsem řadu českých knih a příběhů, které mě bavily.",
    );
    expect(applyEncodingRepair(RUSSIAN_1251, "windows-1251")).toBe("привет мир, это проверка ");
    expect(applyEncodingRepair(RUSSIAN_KOI8, "koi8-r")).toBe("привет мир, это проверка ");
  });

  it("applies windows-1250 to a Central European book", () => {
    expect(detectEncodingRepair(CZECH_1250, "cs")).toEqual({ repair: "windows-1250", confident: true });
  });

  it("only offers windows-1250 for another language with Czech or Polish letters", () => {
    expect(detectEncodingRepair(CZECH_1250, undefined)).toEqual({ repair: "windows-1250", confident: false });
    expect(detectEncodingRepair(CZECH_1250, "en")).toEqual({ repair: "windows-1250", confident: false });
  });

  it("leaves French, Danish and correct Czech text alone", () => {
    expect(detectEncodingRepair(FRENCH, undefined)).toBeNull();
    expect(detectEncodingRepair(FRENCH, "fr")).toBeNull();
    expect(detectEncodingRepair(DANISH, undefined)).toBeNull();
    expect(detectEncodingRepair(DANISH, "da")).toBeNull();
    expect(detectEncodingRepair(CZECH, "cs")).toBeNull();
    expect(detectEncodingRepair("Plain English text.", "en")).toBeNull();
  });

  it("needs several changed letters", () => {
    expect(detectEncodingRepair("Pøíliš málo", "cs")).toBeNull();
  });

  it("picks windows-1251 or KOI8-R for Russian", () => {
    expect(detectEncodingRepair(RUSSIAN_1251.repeat(2), "ru")).toEqual({
      repair: "windows-1251",
      confident: true,
    });
    expect(detectEncodingRepair(RUSSIAN_KOI8.repeat(2), undefined)).toEqual({
      repair: "koi8-r",
      confident: true,
    });
    expect(detectEncodingRepair(RUSSIAN_1251.repeat(2), "fr")).toBeNull();
  });
});

describe("repairing a book", () => {
  it("repairs a confident book and can switch back", () => {
    const repaired = repairBookEncoding(book(utf8ReadAs1252(CZECH), "cs", utf8ReadAs1252("Čech")));
    expect(repaired.title).toBe("Čech");
    expect(repaired.chapters[0]).toEqual({ html: `<p>${CZECH}</p>`, text: CZECH, title: "Čech" });
    expect(repaired.toc[0]?.label).toBe("Čech");
    expect(repaired.textFix?.isEnabled()).toBe(true);
    repaired.textFix?.setEnabled(false);
    expect(repaired.title).toBe("ÄŒech");
    expect(repaired.chapters[0]?.text.startsWith("PÅ™")).toBe(true);
  });

  it("shows a borderline book as it is until the fix is turned on", () => {
    const shown = repairBookEncoding(book(CZECH_1250));
    expect(shown.chapters[0]?.text).toBe(CZECH_1250);
    expect(shown.textFix?.isEnabled()).toBe(false);
    shown.textFix?.setEnabled(true);
    expect(shown.chapters[0]?.text).toBe("Přečetl jsem řadu českých knih a příběhů, které mě bavily.");
  });

  it("returns a clean book untouched", () => {
    const clean = book(CZECH, "cs");
    expect(repairBookEncoding(clean)).toBe(clean);
  });

  it("keeps the silent C1 repair without a notice", () => {
    const c1 = String.fromCharCode(0x9e);
    const repaired = repairBookEncoding(book(`ka${c1}dého ${c1}ena ${c1}ije ${c1}ivot dru${c1}e`, "cs"));
    expect(repaired.chapters[0]?.text).toBe("každého žena žije život druže");
    expect(repaired.textFix).toBeUndefined();
  });
});
