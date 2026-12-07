import { describe, expect, it } from "vitest";
import { blogHref } from "../src/ui/SiteFooter.tsx";

describe("blogHref", () => {
  it("links Czech and Slovak readers to their own blog", () => {
    expect(blogHref("cs")).toBe("/cs/blog/");
    expect(blogHref("sk")).toBe("/sk/blog/");
  });

  it("links every other language to the English blog", () => {
    expect(blogHref("de")).toBe("/blog/");
    expect(blogHref("en")).toBe("/blog/");
  });
});
