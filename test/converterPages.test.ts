import { describe, expect, it } from "vitest";

interface Pair {
  from: string;
  to: string;
  description: string;
  faq: { q: string; a: string }[];
}

const files = import.meta.glob<string>(
  [
    "../public/*/index.html",
    "../public/sitemap.xml",
    "../vite.config.ts",
    "../scripts/converter-pages.json",
    "../package.json",
  ],
  { query: "?raw", import: "default", eager: true },
);

const read = (path: string) => files[`../${path}`] ?? "";
const data = JSON.parse(read("scripts/converter-pages.json")) as {
  formats: Record<string, string>;
  pairs: Pair[];
};
const slugOf = (pair: Pair) => `${pair.from}-to-${pair.to}`;
const slugs = data.pairs.map(slugOf);
const page = (slug: string) => read(`public/${slug}/index.html`);
const between = (html: string, open: string, close: string) => html.split(open)[1]?.split(close)[0] ?? "";
const footerOf = (slug: string) => between(page(slug), '<footer class="site-footer">', "</footer>");
const seoPagePath = () => {
  const literal = /const SEO_PAGE_PATH =\s*\/(.*)\/;/.exec(read("vite.config.ts"))?.[1] ?? "";
  return new RegExp(literal);
};

describe("converter pages", () => {
  it("covers the 29 conversions with a known format on both sides", () => {
    expect(data.pairs).toHaveLength(29);
    expect(new Set(slugs).size).toBe(29);
    for (const pair of data.pairs) {
      expect(data.formats[pair.from]).toBeDefined();
      expect(data.formats[pair.to]).toBeDefined();
      expect(["mobi", "azw3"]).not.toContain(pair.to);
    }
  });

  it("has a committed file for the hub and for every data entry", () => {
    for (const slug of ["convert", ...slugs]) expect(page(slug)).toContain("<!doctype html>");
  });

  it("gives every page a distinct title under 60 characters", () => {
    const titles = ["convert", ...slugs].map((slug) => between(page(slug), "<title>", "</title>"));
    expect(new Set(titles).size).toBe(30);
    expect(titles.filter((title) => title.length === 0 || title.length >= 60)).toEqual([]);
  });

  it("gives every page its own description under 155 characters, one h1 and its canonical", () => {
    const descriptions = new Set<string>();
    for (const slug of ["convert", ...slugs]) {
      const html = page(slug);
      const description = /name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? "";
      expect(description.length).toBeGreaterThan(0);
      expect(description.length).toBeLessThan(155);
      descriptions.add(description);
      expect(html.match(/<h1>/g)).toHaveLength(1);
      expect(html).toContain(
        `<link rel="canonical" href="https://pageturn-ebook-reader.vercel.app/${slug}/" />`,
      );
      expect(html).toContain('property="og:url"');
      expect(html).toContain('name="twitter:card"');
    }
    expect(descriptions.size).toBe(30);
  });

  it("points each pair's call to action at the converter with that pair preselected", () => {
    for (const pair of data.pairs) {
      const html = page(slugOf(pair));
      const hrefs = [...html.matchAll(/href="(\/#\/convert[^"]*)"/g)].map((m) => m[1]);
      expect(hrefs.length).toBeGreaterThanOrEqual(1);
      for (const href of hrefs) expect(href).toBe(`/#/convert?from=${pair.from}&amp;to=${pair.to}`);
    }
  });

  it("describes every pair with a FAQPage and a HowTo and 3 to 5 questions", () => {
    for (const pair of data.pairs) {
      const html = page(slugOf(pair));
      expect(html).toContain('"@type": "FAQPage"');
      expect(html).toContain('"@type": "HowTo"');
      expect(pair.faq.length).toBeGreaterThanOrEqual(3);
      expect(pair.faq.length).toBeLessThanOrEqual(5);
      expect(html.match(/<h3>/g)).toHaveLength(pair.faq.length);
    }
  });

  it("links the hub and three related pairs from each pair page", () => {
    for (const pair of data.pairs) {
      const html = page(slugOf(pair));
      const related = between(html, "<h2>Related pages</h2>", "</main>");
      expect(related).toContain('href="/convert/"');
      const pairLinks = [...related.matchAll(/href="\/([a-z0-9]+-to-[a-z0-9]+)\/"/g)].map((m) => m[1] ?? "");
      expect(pairLinks).toHaveLength(3);
      expect(pairLinks).not.toContain(slugOf(pair));
      for (const link of pairLinks) expect(slugs).toContain(link);
    }
  });

  it("lists every pair on the hub with a call to action to the converter", () => {
    const hub = page("convert");
    for (const pair of data.pairs) expect(hub).toContain(`href="/${slugOf(pair)}/"`);
    expect(hub).toContain('href="/#/convert"');
  });

  it("lists the hub and every pair in the sitemap", () => {
    const locs = [...read("public/sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    for (const slug of ["convert", ...slugs]) {
      expect(locs).toContain(`https://pageturn-ebook-reader.vercel.app/${slug}/`);
    }
    expect(new Set(locs).size).toBe(locs.length);
  });

  it("matches every page with the service worker fallback pattern and no reader route", () => {
    const pattern = seoPagePath();
    for (const slug of ["convert", ...slugs]) expect(pattern.test(`/${slug}/`)).toBe(true);
    expect(pattern.test("/")).toBe(false);
    expect(pattern.test("/index.html")).toBe(false);
    expect(read("vite.config.ts")).toContain('"*/index.html"');
  });

  it("shares one footer that links the hub, on every pair page and every older page", () => {
    const footer = footerOf("convert");
    expect(footer).toContain('<a href="/convert/">E-book converter</a>');
    for (const slug of slugs) expect(footerOf(slug)).toBe(footer);
  });

  it("states that MOBI and AZW3 are not written where Kindle readers land", () => {
    for (const slug of ["mobi-to-epub", "azw3-to-epub", "azw-to-epub"]) {
      expect(page(slug)).toMatch(/not (?:write|written)|do(?:es)? not write|No\. Pageturn writes/);
    }
    expect(page("convert")).toContain("It does not write MOBI or AZW3");
  });

  it("has a package script that runs the generator", () => {
    expect(read("package.json")).toContain('"seo:converter": "node scripts/converter-pages.mjs"');
  });
});
