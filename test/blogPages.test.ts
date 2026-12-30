import { describe, expect, it } from "vitest";
import { LOCALES } from "../src/i18n/locales.ts";

interface SharedPost {
  id: string;
  date: string;
  related: string[];
  guides: string[];
  cta: string;
}

interface LocalPost {
  slug: string;
  title: string;
  description: string;
  summary: string;
}

interface Meta {
  ui: Record<string, string>;
  guides: Record<string, string>;
  posts: Record<string, LocalPost>;
}

const SITE = "https://pageturn-ebook-reader.vercel.app";
const EN_CS_ONLY = ["send-epub-to-kindle", "open-epub-files"];

const raw = import.meta.glob<string>(
  [
    "../public/**/index.html",
    "../public/sitemap.xml",
    "../vite.config.ts",
    "../package.json",
    "../scripts/blog-posts.json",
    "../scripts/blog/*/*.html",
  ],
  { query: "?raw", import: "default", eager: true },
);
const metas = import.meta.glob<Meta>("../scripts/blog/*/meta.json", { import: "default", eager: true });

const read = (path: string) => raw[`../${path}`] ?? "";
const flat = (html: string) => html.replace(/\s+/g, " ").replaceAll(" >", ">");
const shared = JSON.parse(read("scripts/blog-posts.json")) as {
  defaultLanguage: string;
  languages: { code: string; name: string; dir: string }[];
  posts: SharedPost[];
};
const DEFAULT = shared.defaultLanguage;
const metaOf = (code: string) => metas[`../scripts/blog/${code}/meta.json`];
const hasSource = (code: string, id: string) =>
  Boolean(metaOf(code)?.posts[id]) && `../scripts/blog/${code}/${id}.html` in raw;

const blogRoot = (code: string) => (code === DEFAULT ? "/blog/" : `/${code}/blog/`);
const active = shared.languages.filter((language) => metaOf(language.code));
const postPathOf = (code: string, id: string) => `${blogRoot(code)}${metaOf(code)!.posts[id]!.slug}/`;

interface Page {
  path: string;
  code: string;
  dir: string;
  id: string | null;
  html: string;
}

const pages: Page[] = active.flatMap((language) => [
  {
    path: blogRoot(language.code),
    code: language.code,
    dir: language.dir,
    id: null,
    html: flat(read(`public${blogRoot(language.code)}index.html`)),
  },
  ...shared.posts
    .filter((post) => hasSource(language.code, post.id))
    .map((post) => {
      const path = postPathOf(language.code, post.id);
      return {
        path,
        code: language.code,
        dir: language.dir,
        id: post.id,
        html: flat(read(`public${path}index.html`)),
      };
    }),
]);

const between = (html: string, open: string, close: string) => html.split(open)[1]?.split(close)[0] ?? "";
const titleOf = (html: string) => between(html, "<title>", "</title>");
const descriptionOf = (html: string) => /name="description"\s+content="([^"]*)"/.exec(html)?.[1] ?? "";
const hreflangs = (html: string) =>
  Object.fromEntries(
    [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g)].map((m) => [
      m[1],
      m[2],
    ]),
  );
const jsonLd = (html: string) =>
  JSON.parse(between(html, '<script type="application/ld+json">', "</script>")) as Record<string, unknown>[];
const footerOf = (html: string) => between(html, '<footer class="site-footer">', "</footer>");
const existingPaths = new Set(
  Object.keys(raw)
    .filter((key) => key.startsWith("../public/") && key.endsWith("/index.html"))
    .map((key) => key.slice("../public".length, -"index.html".length)),
);
const sitemap = read("public/sitemap.xml");
const sitemapBlocks = sitemap.match(/<url>[\s\S]*?<\/url>/g) ?? [];

describe("blog pages", () => {
  it("offers the same languages and directions as the app", () => {
    expect(shared.languages.map(({ code, dir }) => ({ code, dir }))).toEqual(
      LOCALES.map(({ code, dir }) => ({ code, dir })),
    );
  });

  it("has every app language with every post and only known posts", () => {
    const ids = shared.posts.map((post) => post.id);
    expect(ids).toHaveLength(13);
    for (const { code } of LOCALES) {
      const missing = ids.filter((id) => !hasSource(code, id));
      expect(missing).toEqual(["en", "cs"].includes(code) ? [] : EN_CS_ONLY);
    }
    for (const language of active) {
      for (const id of Object.keys(metaOf(language.code)!.posts)) expect(ids).toContain(id);
    }
  });

  it("writes a page for every translation and none for a missing one", () => {
    for (const page of pages) expect(page.html).toContain("<!doctype html>");
    const blogFiles = [...existingPaths].filter((path) => /^\/(?:[a-z]{2}\/)?blog\//.test(path));
    expect(blogFiles.sort()).toEqual(pages.map((page) => page.path).sort());
  });

  it("sets lang and dir on every page", () => {
    for (const page of pages) {
      const tag = /<html[^>]*>/.exec(page.html)?.[0] ?? "";
      expect(tag).toContain(`lang="${page.code}"`);
      expect(tag.includes('dir="rtl"')).toBe(page.dir === "rtl");
    }
  });

  it("gives every page its own title, description and canonical within the limits", () => {
    expect(new Set(pages.map((page) => `${page.code}:${titleOf(page.html)}`)).size).toBe(pages.length);
    expect(new Set(pages.map((page) => `${page.code}:${descriptionOf(page.html)}`)).size).toBe(pages.length);
    for (const page of pages) {
      expect(titleOf(page.html).length).toBeGreaterThan(0);
      expect(titleOf(page.html).length).toBeLessThan(60);
      expect(descriptionOf(page.html).length).toBeGreaterThan(0);
      expect(descriptionOf(page.html).length).toBeLessThan(155);
      expect(page.html.match(/<h1>/g)).toHaveLength(1);
      expect(page.html).toContain(`<link rel="canonical" href="${SITE}${page.path}" />`);
      expect(page.html).toContain(`<meta property="og:url" content="${SITE}${page.path}" />`);
      expect(page.html).toContain('name="twitter:card"');
    }
  });

  it("describes posts as BlogPosting with a breadcrumb and the index as a Blog", () => {
    for (const page of pages) {
      const blocks = jsonLd(page.html);
      const types = blocks.map((block) => block["@type"]);
      expect(types).toContain("BreadcrumbList");
      if (page.id) {
        const post = blocks.find((block) => block["@type"] === "BlogPosting")!;
        expect(post.datePublished).toBe(EN_CS_ONLY.includes(page.id) ? "2026-12-30" : "2026-12-07");
        const revised = [
          "convert-mobi-to-epub-free",
          "read-kindle-books-without-a-kindle",
          "epub-vs-mobi-vs-azw3",
          "print-an-ebook-as-pdf",
          "install-an-ebook-reader-app",
          ...EN_CS_ONLY,
        ];
        expect(post.dateModified).toBe(revised.includes(page.id) ? "2026-12-30" : "2026-12-07");
        expect(post.inLanguage).toBe(page.code);
        expect(post.url).toBe(`${SITE}${page.path}`);
        expect((post.author as { name: string }).name).toBe("Pageturn");
      } else {
        const blog = blocks.find((block) => block["@type"] === "Blog")!;
        const count = shared.posts.filter((post) => hasSource(page.code, post.id)).length;
        expect(blog.blogPost).toHaveLength(count);
      }
    }
  });

  it("links every translation with reciprocal hreflang alternates and an English x-default", () => {
    for (const page of pages) {
      const alternates = hreflangs(page.html);
      const siblings = pages.filter((other) => other.id === page.id);
      const expected = Object.fromEntries([
        ...siblings.map((other) => [other.code, `${SITE}${other.path}`]),
        ["x-default", `${SITE}${siblings.find((other) => other.code === DEFAULT)!.path}`],
      ]);
      expect(alternates).toEqual(expected);
      for (const href of Object.values(alternates)) {
        const target = pages.find((other) => `${SITE}${other.path}` === href)!;
        expect(hreflangs(target.html)[page.code]).toBe(`${SITE}${page.path}`);
      }
    }
  });

  it("points no hreflang or switcher link at a language that lacks the post", () => {
    for (const page of pages) {
      for (const language of shared.languages) {
        const exists = pages.some((other) => other.id === page.id && other.code === language.code);
        expect(page.html.includes(`hreflang="${language.code}"`)).toBe(exists);
      }
    }
  });

  it("shows a language switcher that links the same post in the other languages", () => {
    for (const page of pages) {
      const switcher = between(page.html, '<nav class="language-switcher"', "</nav>");
      const links = [...switcher.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).sort();
      const siblings = pages
        .filter((other) => other.id === page.id && other !== page)
        .map((other) => other.path);
      expect(links).toEqual(siblings.sort());
    }
  });

  it("localizes the page template strings", () => {
    for (const page of pages) {
      const ui = metaOf(page.code)!.ui;
      expect(page.html).toContain(`<a class="button small" href="/">${ui.openReader}</a`);
      expect(page.html).toContain(`aria-label="${ui.breadcrumb}"`);
      if (page.id) {
        expect(page.html).toContain(ui.minRead!.split("{n}")[1]!.trim());
        expect(page.html).toContain(`<h2>${ui.guides}</h2`);
      }
    }
  });

  it("lists each language's posts newest first on its index", () => {
    for (const language of active) {
      const index = flat(read(`public${blogRoot(language.code)}index.html`));
      const listed = [
        ...between(index, '<ul class="post-list">', "</main>").matchAll(/<h2>\s*<a href="([^"]+)"/g),
      ].map((m) => m[1]);
      const expected = shared.posts
        .map((post, order) => ({ post, order }))
        .filter(({ post }) => hasSource(language.code, post.id))
        .sort((a, b) => b.post.date.localeCompare(a.post.date) || a.order - b.order)
        .map(({ post }) => postPathOf(language.code, post.id));
      expect(listed).toEqual(expected);
    }
  });

  it("lists every blog page in the sitemap with the same alternates as the page", () => {
    expect(sitemap).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
    for (const page of pages) {
      const block = sitemapBlocks.find((entry) => entry.includes(`<loc>${SITE}${page.path}</loc>`));
      expect(block).toBeDefined();
      const alternates = Object.fromEntries(
        [...block!.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)" \/>/g)].map(
          (m) => [m[1], m[2]],
        ),
      );
      expect(alternates).toEqual(hreflangs(page.html));
    }
    const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(new Set(locs).size).toBe(locs.length);
  });

  it("links the blog from the footer of every static page", () => {
    const aboutFooter = footerOf(flat(read("public/about/index.html")));
    const czechFooter = footerOf(flat(read("public/cs/o-pageturnu/index.html")));
    expect(aboutFooter).toContain('<a href="/blog/">Blog</a>');
    expect(czechFooter).toContain('<a href="/cs/blog/">Blog</a>');
    for (const path of existingPaths) {
      const blog = path.startsWith("/cs/") ? "/cs/blog/" : "/blog/";
      expect(footerOf(read(`public${path}index.html`))).toContain(`<a href="${blog}">Blog</a>`);
    }
    for (const page of pages)
      expect(footerOf(page.html)).toBe(page.code === "cs" ? czechFooter : aboutFooter);
  });

  it("resolves every internal link on a blog page", () => {
    for (const page of pages) {
      expect(page.html).not.toContain('href="post:');
      const hrefs = [...page.html.matchAll(/href="(\/[^"]*)"/g)].map((m) => m[1]!.replaceAll("&amp;", "&"));
      for (const href of hrefs) {
        if (href === "/" || href.startsWith("/#") || href.startsWith("/?")) continue;
        if (/^\/[\w.-]+\.(?:css|svg|png)$/.test(href)) continue;
        expect(existingPaths, `${page.path} links ${href}`).toContain(href);
      }
    }
  });

  it("puts the app first with an Open the reader button and a call to action in every post", () => {
    for (const page of pages.filter((candidate) => candidate.id)) {
      const post = shared.posts.find((candidate) => candidate.id === page.id)!;
      const ctas = page.html.match(/<aside class="cta-box">/g) ?? [];
      expect(ctas).toHaveLength(2);
      expect(page.html).toContain(`<a class="button" href="${post.cta.replaceAll("&", "&amp;")}">`);
      expect(post.cta.startsWith("/")).toBe(true);
      expect(post.cta === "/" || post.cta.startsWith("/#") || post.cta.startsWith("/?")).toBe(true);
    }
  });

  it("keeps blog pages out of the service worker fallback and the precache", () => {
    const config = read("vite.config.ts");
    const literal = /const SEO_PAGE_PATH =\s*\/(.*)\/;/.exec(config)?.[1] ?? "";
    const pattern = new RegExp(literal);
    for (const page of pages) expect(pattern.test(page.path)).toBe(true);
    expect(pattern.test("/")).toBe(false);
    expect(config).toContain('"blog/**"');
    expect(config).toContain('"*/blog/**"');
  });

  it("has a package script that runs the generator", () => {
    expect(read("package.json")).toContain('"seo:blog": "node scripts/blog-pages.mjs"');
  });
});
