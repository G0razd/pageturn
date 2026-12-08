import { describe, expect, it } from "vitest";
import { LOCALES } from "../src/i18n/locales.ts";
import { blogHref } from "../src/ui/SiteFooter.tsx";

describe("blogHref", () => {
  it("links every translated language to its own blog", () => {
    expect(blogHref("cs")).toBe("/cs/blog/");
    expect(blogHref("de")).toBe("/de/blog/");
    expect(blogHref("ar")).toBe("/ar/blog/");
    for (const { code } of LOCALES.filter(({ code }) => code !== "en")) {
      expect(blogHref(code)).toBe(`/${code}/blog/`);
    }
  });

  it("links English and unknown languages to the English blog", () => {
    expect(blogHref("en")).toBe("/blog/");
    expect(blogHref("xx")).toBe("/blog/");
  });
});
