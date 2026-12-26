import { describe, expect, it } from "vitest";
import { languageCode, sameLanguage } from "../src/textRules/language.ts";

describe("rule set language", () => {
  it.each([
    ["cs", "cs"],
    ["cs-CZ", "cs"],
    ["pt_BR", "pt"],
    ["cze", "cs"],
    ["ces", "cs"],
    ["Czech", "cs"],
    [" čeština ", "cs"],
    ["CESTINA", "cs"],
    ["Tschechisch", "cs"],
    ["Slovenčina", "sk"],
    ["Slovenščina", "sl"],
    ["日本語", "ja"],
    ["简体中文", "zh"],
    ["हिन्दी", "hi"],
    ["hun", "hu"],
    ["Hungarian", "hu"],
    ["Klingonish", "klingonish"],
    ["und", ""],
    ["", ""],
    [undefined, ""],
  ])("reads %s as %s", (written, code) => {
    expect(languageCode(written)).toBe(code);
  });

  it("runs Czech rules in a Czech book however either side writes it", () => {
    for (const rules of ["cze", "ces", "cs-CZ", "Czech"])
      for (const book of ["cs", "cs-CZ", "cze"]) expect(sameLanguage(rules, book)).toBe(true);
  });

  it("keeps other languages out, and unknown languages in", () => {
    expect(sameLanguage("sk", "cs")).toBe(false);
    expect(sameLanguage("German", "cs")).toBe(false);
    expect(sameLanguage("Klingonish", "cs")).toBe(false);
    expect(sameLanguage("", "cs")).toBe(true);
    expect(sameLanguage("cs", undefined)).toBe(true);
  });
});
