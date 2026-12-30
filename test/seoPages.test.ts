import { describe, expect, it } from "vitest";
import { aboutHref, convertHref, readerLinks } from "../src/ui/siteLinks.ts";

const SLUGS = [
  "mobi-reader",
  "epub-reader",
  "azw3-reader",
  "pdf-reader",
  "djvu-reader",
  "fb2-reader",
  "cbz-cbr-comic-reader",
  "how-to-open-mobi-files",
  "embed-ebook-reader",
  "about",
  "install-ebook-app",
  "convert",
];

const files = import.meta.glob<string>(
  [
    "../public/*/index.html",
    "../public/cs/*/index.html",
    "../public/sitemap.xml",
    "../public/404.html",
    "../vite.config.ts",
  ],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);

const read = (path: string) => files[`../${path}`] ?? "";
const page = (slug: string) => read(`public/${slug}/index.html`);
const between = (html: string, open: string, close: string) => html.split(open)[1]?.split(close)[0] ?? "";

describe("seo pages", () => {
  it("lists the home page and every page in the sitemap", () => {
    const locs = [...read("public/sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(locs.slice(0, SLUGS.length + 1)).toEqual([
      "https://pageturn-ebook-reader.vercel.app/",
      ...SLUGS.map((slug) => `https://pageturn-ebook-reader.vercel.app/${slug}/`),
    ]);
  });

  it("gives every page a distinct title under 60 characters", () => {
    const titles = SLUGS.map((slug) => between(page(slug), "<title>", "</title>"));
    expect(new Set(titles).size).toBe(SLUGS.length);
    expect(titles.filter((title) => title.length >= 60)).toEqual([]);
  });

  it("gives every page a description under 155 characters, one h1 and its canonical", () => {
    for (const slug of SLUGS) {
      const html = page(slug);
      expect((/name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? "").length).toBeLessThan(155);
      expect(html.match(/<h1>/g)).toHaveLength(1);
      expect(html).toContain(
        `<link rel="canonical" href="https://pageturn-ebook-reader.vercel.app/${slug}/" />`,
      );
      expect(html).toContain('<a class="button" href="/');
    }
  });

  it("links every page from every footer", () => {
    for (const slug of SLUGS) {
      const footer = between(page(slug), '<footer class="site-footer">', "</footer>");
      for (const other of SLUGS) expect(footer).toContain(`href="/${other}/"`);
      expect(footer).toContain("https://github.com/G0razd/pageturn/issues/new");
    }
  });

  it("keeps the slugs out of the service worker fallback", () => {
    const config = read("vite.config.ts");
    for (const slug of SLUGS) expect(config).toContain(slug);
  });
});

const SITE = "https://pageturn-ebook-reader.vercel.app";
const czechPages = Object.keys(files)
  .filter((path) => path.startsWith("../public/cs/"))
  .map((path) => path.slice("../public".length, -"index.html".length))
  .filter((path) => path !== "/cs/blog/");
const html = (path: string) => read(`public${path}index.html`);
const alternatesOf = (source: string) =>
  Object.fromEntries(
    [...source.matchAll(/<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"/g)].map((m) => [
      m[1],
      m[2],
    ]),
  );

describe("czech pages", () => {
  it("cover the 11 guides, the converter hub and the 29 conversions", () => {
    expect(czechPages).toHaveLength(41);
    expect(czechPages).toContain("/cs/ctecka-mobi/");
    expect(czechPages).toContain("/cs/prevodnik-e-knih/");
    expect(czechPages).toContain("/cs/mobi-na-epub/");
  });

  it("have their own title, description, canonical and language", () => {
    expect(new Set(czechPages.map((path) => between(html(path), "<title>", "</title>"))).size).toBe(41);
    for (const path of czechPages) {
      const source = html(path);
      expect(between(source, "<title>", "</title>").length).toBeLessThan(60);
      const description = /name="description"\s+content="([^"]*)"/.exec(source)?.[1] ?? "";
      expect(description.length).toBeGreaterThan(50);
      expect(description.length).toBeLessThan(155);
      expect(source).toContain('<html lang="cs"');
      expect(source).toContain(`<link rel="canonical" href="${SITE}${path}" />`);
      expect(source.match(/<h1>/g)).toHaveLength(1);
    }
  });

  it("pair with one English page that links back, in the page and in the sitemap", () => {
    const partners = czechPages.map((path) => {
      const alternates = alternatesOf(html(path));
      expect(alternates.cs).toBe(`${SITE}${path}`);
      expect(alternates["x-default"]).toBe(alternates.en);
      const english = alternates.en!.slice(SITE.length);
      expect(alternatesOf(html(english))).toEqual(alternates);
      return english;
    });
    expect(new Set(partners).size).toBe(41);
    for (const path of czechPages) expect(read("public/sitemap.xml")).toContain(`<loc>${SITE}${path}</loc>`);
  });

  it("link Czech pages, not their English versions, outside the language switcher", () => {
    for (const path of czechPages) {
      const body = html(path).replace(/<nav class="language-switcher"[\s\S]*?<\/nav>/, "");
      const pages = [...body.matchAll(/<a[^>]*href="(\/[a-z][^"#?.]*\/)"/g)].map((m) => m[1]!);
      expect(pages.length).toBeGreaterThan(12);
      for (const href of pages) {
        expect(href).toMatch(/^\/cs\//);
        if (!href.startsWith("/cs/blog/")) expect(czechPages, `${path} links ${href}`).toContain(href);
      }
    }
  });
});

describe("app footer links", () => {
  it("lead to existing pages in Czech and English", () => {
    expect(readerLinks("cs")[0]).toEqual({ label: "MOBI", href: "/cs/ctecka-mobi/" });
    expect(readerLinks("de")[0]).toEqual({ label: "MOBI", href: "/mobi-reader/" });
    for (const locale of ["cs", "en"]) {
      const hrefs = [...readerLinks(locale).map(({ href }) => href), convertHref(locale), aboutHref(locale)];
      expect(hrefs).toHaveLength(9);
      for (const href of hrefs) expect(html(href), href).toContain("<!doctype html>");
    }
  });
});

describe("not found page", () => {
  it("stays out of search results and out of the precache", () => {
    expect(read("public/404.html")).toContain('<meta name="robots" content="noindex" />');
    expect(read("vite.config.ts")).toContain('"404.html"');
  });
});
