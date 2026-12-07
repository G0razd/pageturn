import { describe, expect, it } from "vitest";
import { plainCopyText } from "../src/reader/copyText.ts";

describe("plainCopyText", () => {
  it("drops soft hyphens and zero-width characters", () => {
    expect(plainCopyText("pro\u00ADhlíd\u200Bneme\uFEFF most")).toBe("prohlídneme most");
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
