import { describe, expect, it } from "vitest";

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
  ["../public/*/index.html", "../public/sitemap.xml", "../vite.config.ts"],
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
