import { afterEach, describe, expect, it } from "vitest";
import { detectLocale, directionOf, LOCALES } from "../src/i18n/locales.ts";
import { en, type MessageKey } from "../src/i18n/messages/en.ts";
import { MESSAGES } from "../src/i18n/messages/all.ts";
import { registerMessages } from "../src/i18n/messages/index.ts";
import { setActiveLocale, t, translateFor } from "../src/i18n/translate.ts";

registerMessages(MESSAGES);

const KEYS = Object.keys(en) as MessageKey[];

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort();

const forms = (entry: string | Record<string, string | undefined>) =>
  typeof entry === "string"
    ? [entry]
    : Object.values(entry).filter((form): form is string => form !== undefined);

describe("detectLocale", () => {
  it("picks the first supported browser language", () => {
    expect(detectLocale(["cs-CZ"], null)).toBe("cs");
    expect(detectLocale(["xx", "de-AT", "fr"], null)).toBe("de");
  });

  it("drops the region", () => {
    expect(detectLocale(["pt-PT", "en"], null)).toBe("pt");
    expect(detectLocale(["zh-Hans-CN"], null)).toBe("zh");
  });

  it("falls back to English", () => {
    expect(detectLocale(["xx"], null)).toBe("en");
    expect(detectLocale([], null)).toBe("en");
  });

  it("lets a stored choice win", () => {
    expect(detectLocale(["cs-CZ"], "ja")).toBe("ja");
  });

  it("ignores a stored value that is not a supported language", () => {
    expect(detectLocale(["de"], "xx")).toBe("de");
  });

  it("maps the legacy Indonesian code", () => {
    expect(detectLocale(["in"], null)).toBe("id");
  });
});

describe("directionOf", () => {
  it("is right-to-left only for Arabic", () => {
    expect(directionOf("ar")).toBe("rtl");
    expect(LOCALES.filter((locale) => locale.dir === "rtl").map((locale) => locale.code)).toEqual(["ar"]);
  });
});

describe("translateFor", () => {
  it("interpolates named parameters", () => {
    expect(translateFor("en", "app.opening", { name: "Dune" })).toBe("Opening “Dune”…");
    expect(translateFor("cs", "app.opening", { name: "Dune" })).toBe("Otevírám „Dune“…");
  });

  it("leaves an unknown placeholder visible", () => {
    expect(translateFor("en", "app.opening")).toBe("Opening “{name}”…");
  });

  it("formats numeric parameters for the locale", () => {
    expect(translateFor("en", "shelf.bookCount", { count: 1234 })).toBe("1,234 books");
    expect(translateFor("de", "shelf.bookCount", { count: 1234 })).toBe("1.234 Bücher");
  });

  it("chooses English plural forms", () => {
    expect(translateFor("en", "shelf.bookCount", { count: 1 })).toBe("1 book");
    expect(translateFor("en", "shelf.bookCount", { count: 0 })).toBe("0 books");
    expect(translateFor("en", "shelf.bookCount", { count: 12 })).toBe("12 books");
  });

  it("chooses Czech plural forms", () => {
    const books = (count: number) => translateFor("cs", "shelf.bookCount", { count });
    expect(books(1)).toBe("1 kniha");
    expect(books(2)).toBe("2 knihy");
    expect(books(4)).toBe("4 knihy");
    expect(books(5)).toBe("5 knih");
    expect(books(0)).toBe("0 knih");
    expect(books(22)).toBe("22 knih");
    expect(books(100)).toBe("100 knih");
    expect(translateFor("cs", "shelf.filteredCount", { shown: 3, count: 12 })).toBe("3 z 12 knih");
    expect(translateFor("cs", "shelf.filteredCount", { shown: 0, count: 1 })).toBe("0 z 1 knihy");
  });

  it("chooses Arabic plural forms", () => {
    const books = (count: number) => translateFor("ar", "shelf.bookCount", { count });
    expect(books(0)).toBe("لا كتب");
    expect(books(1)).toBe("كتاب واحد");
    expect(books(2)).toBe("كتابان");
    expect(books(3)).toBe("3 كتب");
    expect(books(10)).toBe("10 كتب");
    expect(books(11)).toBe("11 كتابًا");
    expect(books(100)).toBe("100 كتاب");
  });

  it("chooses Russian, Polish and Ukrainian plural forms", () => {
    expect(translateFor("ru", "shelf.bookCount", { count: 1 })).toBe("1 книга");
    expect(translateFor("ru", "shelf.bookCount", { count: 3 })).toBe("3 книги");
    expect(translateFor("ru", "shelf.bookCount", { count: 11 })).toBe("11 книг");
    expect(translateFor("ru", "shelf.bookCount", { count: 21 })).toBe("21 книга");
    expect(translateFor("pl", "shelf.bookCount", { count: 2 })).toBe("2 książki");
    expect(translateFor("pl", "shelf.bookCount", { count: 5 })).toBe("5 książek");
    expect(translateFor("pl", "shelf.bookCount", { count: 22 })).toBe("22 książki");
    expect(translateFor("uk", "shelf.bookCount", { count: 4 })).toBe("4 книги");
    expect(translateFor("uk", "shelf.bookCount", { count: 25 })).toBe("25 книг");
  });

  it("has no plural distinction in Japanese", () => {
    expect(translateFor("ja", "shelf.bookCount", { count: 1 })).toBe("1 冊");
    expect(translateFor("ja", "shelf.bookCount", { count: 7 })).toBe("7 冊");
  });
});

describe("t", () => {
  afterEach(() => setActiveLocale("en"));

  it("translates into the active locale", () => {
    expect(t("nav.library")).toBe("Library");
    setActiveLocale("cs");
    expect(t("nav.library")).toBe("Knihovna");
    expect(t("shelf.bookCount", { count: 3 })).toBe("3 knihy");
  });
});

describe("message catalogue", () => {
  it("has a catalogue for every locale", () => {
    expect(Object.keys(MESSAGES).sort()).toEqual(LOCALES.map((locale) => locale.code).sort());
    expect(LOCALES).toHaveLength(19);
  });

  describe.each(LOCALES.map((locale) => locale.code))("%s", (code) => {
    const messages = MESSAGES[code] as Record<MessageKey, string | Record<string, string | undefined>>;

    it("has every key with a non-empty value", () => {
      expect(Object.keys(messages).sort()).toEqual([...KEYS].sort());
      for (const key of KEYS) for (const form of forms(messages[key])) expect(form.trim(), key).not.toBe("");
    });

    it("uses only placeholders of the English message", () => {
      for (const key of KEYS) {
        const expected = [...placeholders(forms(en[key])[0]!)];
        for (const form of forms(messages[key]))
          expect(expected, `${code} ${key}`).toEqual(expect.arrayContaining(placeholders(form)));
      }
    });

    it("has a form for every plural category its integers use", () => {
      const rules = new Intl.PluralRules(code);
      const used = new Set(Array.from({ length: 1001 }, (_, count) => rules.select(count)));
      for (const key of KEYS) {
        const entry = messages[key];
        if (typeof entry === "string") continue;
        for (const category of used)
          expect(entry[category] ?? entry.other, `${code} ${key} ${category}`).toBeTruthy();
        expect(
          Object.keys(entry).every(
            (category) =>
              category === "other" || used.has(category as Intl.LDMLPluralRule) || category === "many",
          ),
        ).toBe(true);
      }
    });
  });
});
