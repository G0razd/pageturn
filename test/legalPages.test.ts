import { describe, expect, it } from "vitest";
import { privacyHref, termsHref } from "../src/ui/siteLinks.ts";

const pages = import.meta.glob<string>(["../privacy/*.html", "../terms/*.html", "../cs/*/*.html"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const config = import.meta.glob<string>("../vite.config.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

describe("privacy page and terms", () => {
  it("opens the Czech pages for Czech and Slovak readers and the English ones for the rest", () => {
    expect([privacyHref("cs"), termsHref("cs")]).toEqual(["/cs/ochrana-soukromi/", "/cs/podminky/"]);
    expect([privacyHref("sk"), termsHref("sk")]).toEqual(["/cs/ochrana-soukromi/", "/cs/podminky/"]);
    expect([privacyHref("de"), termsHref("de")]).toEqual(["/privacy/", "/terms/"]);
  });

  it("names who runs Pageturn on every page", () => {
    expect(Object.keys(pages)).toHaveLength(4);
    for (const [path, html] of Object.entries(pages)) {
      expect(html, path).toContain("%VITE_OPERATOR_NAME%");
      expect(html, path).toContain('href="mailto:%VITE_OPERATOR_EMAIL%"');
    }
  });

  it("links only to pages that exist, in both languages", () => {
    const known = ["/privacy/", "/terms/", "/cs/ochrana-soukromi/", "/cs/podminky/"];
    const linked = Object.values(pages).flatMap((html) =>
      [...html.matchAll(/href="(\/(?:privacy|terms|cs\/(?:ochrana|podm)[^/]*)\/)"/g)].map(
        (match) => match[1]!,
      ),
    );
    expect([...new Set(linked)].sort()).toEqual([...known].sort());
  });

  it("keeps the installed app from answering for them", () => {
    const source = /SEO_PAGE_PATH =\s*\/(.*)\/;/.exec(Object.values(config)[0]!)![1]!;
    const pattern = new RegExp(source);
    for (const path of ["/privacy/", "/terms/", "/cs/ochrana-soukromi/", "/cs/podminky/"])
      expect(pattern.test(path)).toBe(true);
  });
});
