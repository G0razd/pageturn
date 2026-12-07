import { describe, expect, it } from "vitest";
import { detectLanguage, normalizeLanguage } from "../src/lookup/language.ts";

describe("normalizeLanguage", () => {
  it("reduces BCP-47 tags and three-letter codes to a supported code", () => {
    expect(normalizeLanguage("en-US")).toBe("en");
    expect(normalizeLanguage("cs_CZ")).toBe("cs");
    expect(normalizeLanguage("ces")).toBe("cs");
    expect(normalizeLanguage("zh-Hans")).toBe("zh");
  });

  it("returns undefined for unknown or empty tags", () => {
    expect(normalizeLanguage("tlh")).toBeUndefined();
    expect(normalizeLanguage("")).toBeUndefined();
    expect(normalizeLanguage(undefined)).toBeUndefined();
  });
});

describe("detectLanguage by script", () => {
  it.each([
    ["Привет мир", "ru"],
    ["Привіт, їжак", "uk"],
    ["Съешь ещё", "ru"],
    ["こんにちは世界", "ja"],
    ["日本語の本", "ja"],
    ["你好世界", "zh"],
    ["안녕하세요", "ko"],
    ["مرحبا بالعالم", "ar"],
    ["नमस्ते दुनिया", "hi"],
    ["Γειά σου", "el"],
    ["שלום עולם", "he"],
  ])("%s -> %s", (text, expected) => {
    expect(detectLanguage(text)).toBe(expected);
  });

  it("reads han-only text as Japanese when the book is Japanese", () => {
    expect(detectLanguage("世界", "ja")).toBe("ja");
    expect(detectLanguage("世界", "en")).toBe("zh");
  });

  it("keeps Ukrainian for plain Cyrillic in a Ukrainian book", () => {
    expect(detectLanguage("мова", "uk-UA")).toBe("uk");
    expect(detectLanguage("мова", "en")).toBe("ru");
  });
});

describe("detectLanguage for Latin text", () => {
  it.each([
    ["příliš žluťoučký kůň", "cs"],
    ["Straße", "de"],
    ["¿Qué pasa?", "es"],
    ["coração", "pt"],
    ["où est le garçon", "fr"],
    ["zażółć gęślą", "pl"],
    ["ľúbostný ôsmy", "sk"],
  ])("%s -> %s", (text, expected) => {
    expect(detectLanguage(text)).toBe(expected);
  });

  it("uses the book language when the text has no distinctive letters", () => {
    expect(detectLanguage("zahrada", "cs")).toBe("cs");
    expect(detectLanguage("garden")).toBe("en");
  });

  it("falls back to English when the book language is not Latin-script", () => {
    expect(detectLanguage("garden", "ru")).toBe("en");
  });

  it("keeps the book language when it explains the distinctive letters", () => {
    expect(detectLanguage("šťastný", "sk")).toBe("sk");
    expect(detectLanguage("šťastný", "cs")).toBe("cs");
    expect(detectLanguage("šťastný", "en")).toBe("cs");
  });

  it("overrides a wrong book language when the letters point elsewhere", () => {
    expect(detectLanguage("Straße", "cs")).toBe("de");
  });
});
