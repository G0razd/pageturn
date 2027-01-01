import { describe, expect, it } from "vitest";
import { plainCopyText } from "../src/reader/copyText.ts";

describe("plainCopyText", () => {
  it("drops soft hyphens and zero-width characters", () => {
    expect(plainCopyText("pro\u00ADhlíd\u200Bneme\uFEFF most")).toBe("prohlídneme most");
  });

  it("drops every invisible character that carries no spelling", () => {
    expect(plainCopyText("a\u00ADb\u200Bc\u2060d\uFEFFe")).toBe("abcde");
  });

  it("keeps the joiners that Persian, Hindi and emoji are spelled with", () => {
    expect(plainCopyText("\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645")).toBe(
      "\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645",
    );
    expect(plainCopyText("\u0915\u094D\u200D\u0937")).toBe("\u0915\u094D\u200D\u0937");
    expect(plainCopyText("\u{1F468}\u200D\u{1F469}\u200D\u{1F467}")).toBe(
      "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}",
    );
  });

  it("turns non-breaking and odd spaces into one plain space", () => {
    expect(plainCopyText("řekl\u00A0stařec.\u2009„Ano\u202F?“\t  Dobře")).toBe("řekl stařec. „Ano ?“ Dobře");
  });

  it("keeps paragraph breaks but collapses runs of blank lines and trims lines", () => {
    expect(plainCopyText("  První odstavec.  \r\n\r\n\r\n\r\n Druhý odstavec.\nřádek ")).toBe(
      "První odstavec.\n\nDruhý odstavec.\nřádek",
    );
  });
});
