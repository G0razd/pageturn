// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { booksIn, CATALOG_LANGUAGES } from "../src/catalog/freeBooks.ts";
import {
  addLanguage,
  choiceToSave,
  loadLanguages,
  parseLanguages,
  removeLanguage,
  saveLanguages,
  shelfTitleKey,
  shownLanguages,
} from "../src/catalog/shelfLanguages.ts";

const KEY = "pageturn-free-books-languages";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("CATALOG_LANGUAGES", () => {
  it("lists only the languages that have books", () => {
    expect(CATALOG_LANGUAGES).toEqual(["en", "cs", "de", "fr", "es", "it", "pt", "pl", "nl", "ja", "zh"]);
    expect(booksIn("cs")[0]?.title).toBe("R.U.R.");
    expect(booksIn("sk")).toEqual([]);
  });
});

describe("parseLanguages", () => {
  it("reads a saved choice in its order", () => {
    expect(parseLanguages('["de","cs"]', ["en", "cs", "de"])).toEqual(["de", "cs"]);
  });

  it("drops unknown languages, languages without books and repeats", () => {
    expect(parseLanguages('["xx","sk",7,"de","de"]', ["en", "de"])).toEqual(["de"]);
  });

  it("counts anything unusable as no choice", () => {
    for (const raw of [null, "", "{", '"de"', "[]", '["sk"]'])
      expect(parseLanguages(raw, ["en", "de"]), String(raw)).toBeNull();
  });
});

describe("shownLanguages", () => {
  it("shows the default shelf without a saved choice", () => {
    expect(shownLanguages(null, "sk", "en")).toEqual(["en"]);
  });

  it("puts the interface language first", () => {
    expect(shownLanguages(["en", "de", "cs"], "cs", "cs")).toEqual(["cs", "en", "de"]);
  });

  it("keeps a choice that leaves the interface language out", () => {
    expect(shownLanguages(["de", "fr"], "cs", "cs")).toEqual(["de", "fr"]);
  });
});

describe("adding and removing", () => {
  it("adds a language at the end, once", () => {
    expect(addLanguage(["en"], "cs")).toEqual(["en", "cs"]);
    expect(addLanguage(["en", "cs"], "cs")).toEqual(["en", "cs"]);
  });

  it("removes a language but never the last one", () => {
    expect(removeLanguage(["en", "cs"], "en")).toEqual(["cs"]);
    expect(removeLanguage(["cs"], "cs")).toEqual(["cs"]);
  });

  it("saves nothing once the choice is the default shelf again", () => {
    expect(choiceToSave(["en"], "en")).toBeNull();
    expect(choiceToSave(["cs"], "en")).toEqual(["cs"]);
    expect(choiceToSave(["en", "cs"], "en")).toEqual(["en", "cs"]);
  });
});

describe("shelfTitleKey", () => {
  it("names the language only when the title can", () => {
    expect(shelfTitleKey(["cs"], "cs")).toBe("catalog.title");
    expect(shelfTitleKey(["en"], "sk")).toBe("catalog.titleEnglish");
    expect(shelfTitleKey(["de"], "en")).toBe("catalog.titleAll");
    expect(shelfTitleKey(["en", "de"], "en")).toBe("catalog.titleAll");
  });
});

describe("saved choice", () => {
  it("survives a reload and is cleared by the default", () => {
    saveLanguages(["en", "de"]);
    expect(localStorage.getItem(KEY)).toBe('["en","de"]');
    expect(loadLanguages(["en", "de"])).toEqual(["en", "de"]);
    saveLanguages(null);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("falls back to the default when storage is blocked", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    expect(loadLanguages(["en"])).toBeNull();
    expect(() => saveLanguages(["en"])).not.toThrow();
  });
});
