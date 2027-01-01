import { describe, expect, it } from "vitest";
import { t } from "../src/i18n/translate.ts";
import { pageLabel } from "../src/reader/pageLabel.ts";

const COVER_300_PAGES_AND_END = 302;

describe("pageLabel", () => {
  it("names the cover", () => {
    expect(pageLabel(t, 0, COVER_300_PAGES_AND_END)).toBe("Cover of 300");
  });

  it("numbers the first and the last page of text", () => {
    expect(pageLabel(t, 1, COVER_300_PAGES_AND_END)).toBe("Page 1 of 300");
    expect(pageLabel(t, 299, COVER_300_PAGES_AND_END)).toBe("Page 299 of 300");
    expect(pageLabel(t, 300, COVER_300_PAGES_AND_END)).toBe("Page 300 of 300");
  });

  it("keeps the last page number on the end page", () => {
    expect(pageLabel(t, 301, COVER_300_PAGES_AND_END)).toBe("Page 300 of 300");
  });
});
