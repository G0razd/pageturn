import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const readJson = (...path) => JSON.parse(readFileSync(join(scriptsDir, ...path), "utf8"));
const has = (...path) => existsSync(join(scriptsDir, ...path));

export const publicDir = join(scriptsDir, "..", "public");
export const SITE = "https://pageturn-ebook-reader.vercel.app";
export const absolute = (path) => `${SITE}${path}`;

const blogShared = readJson("blog-posts.json");
export const DEFAULT = blogShared.defaultLanguage;
const prefix = (code) => (code === DEFAULT ? "/" : `/${code}/`);

export const {
  updated: GUIDES_UPDATED,
  homeUpdated: HOME_UPDATED,
  guides: GUIDE_IDS,
  readers: READERS,
  posts: GUIDE_POSTS,
} = readJson("guides.json");

const converterFile = (code) => (code === DEFAULT ? "converter-pages.json" : `converter-pages.${code}.json`);

export const siteLanguages = blogShared.languages
  .filter(({ code }) => has("guides", code, "meta.json"))
  .map((language) => ({
    ...language,
    site: readJson("guides", language.code, "meta.json"),
    converter: readJson(converterFile(language.code)),
  }));
const defaultSite = siteLanguages.find(({ code }) => code === DEFAULT);

export const guideSource = (language, id) =>
  readFileSync(join(scriptsDir, "guides", language.code, `${id}.html`), "utf8").trim();

export const HUB = "convert";
export const pairId = ({ from, to }) => `${from}-to-${to}`;
export const pairs = defaultSite.converter.pairs;
export const converterUpdated = defaultSite.converter.updated;

const pathsOf = (language) => {
  const { site, converter, code } = language;
  const slugs = [
    ...GUIDE_IDS.map((id) => [id, site.guides[id].slug]),
    [HUB, converter.hub.slug],
    ...pairs.map(({ from, to }) => [
      pairId({ from, to }),
      converter.ui.pairSlug.replace("{from}", from).replace("{to}", to),
    ]),
    ["blog", "blog"],
  ];
  return new Map(slugs.map(([id, slug]) => [`/${id}/`, `${prefix(code)}${slug}/`]));
};
const paths = new Map(siteLanguages.map((language) => [language.code, pathsOf(language)]));

export const pagePath = (code, id) => {
  const path = paths.get(code)?.get(`/${id}/`);
  if (!path) throw new Error(`${code}: no page ${id}`);
  return path;
};
export const localizePath = (code, href) => paths.get(code)?.get(href) ?? href;
export const localizeLinks = (code, html) =>
  html.replace(/href="(\/[^"#?]*)"/g, (_, href) => `href="${localizePath(code, href)}"`);

export const siteAlternates = (id) =>
  siteLanguages.map((language) => ({
    hreflang: language.code,
    path: pagePath(language.code, id),
    language,
  }));

const hasPostSource = (code, meta, id) => meta.posts[id] && has("blog", code, `${id}.html`);

export const posts = blogShared.posts
  .map((post, order) => ({ ...post, order }))
  .sort((a, b) => b.date.localeCompare(a.date) || a.order - b.order);
export const blogLanguages = blogShared.languages
  .filter(({ code }) => has("blog", code, "meta.json"))
  .map((language) => {
    const meta = readJson("blog", language.code, "meta.json");
    return {
      ...language,
      meta,
      translated: posts.filter((post) => hasPostSource(language.code, meta, post.id)),
    };
  });
export const postSource = (language, post) =>
  readFileSync(join(scriptsDir, "blog", language.code, `${post.id}.html`), "utf8").trim();

export const hasPost = (language, post) => language.translated.includes(post);
export const blogPath = ({ code }) => `${prefix(code)}blog/`;
export const postPath = (language, post) => `${blogPath(language)}${language.meta.posts[post.id].slug}/`;
export const postUpdated = (post) => post.updated ?? post.date;
export const newestUpdate = (language) => language.translated.map(postUpdated).sort().at(-1);

export const blogAlternates = () =>
  blogLanguages.map((language) => ({ hreflang: language.code, path: blogPath(language), language }));
export const postAlternates = (post) =>
  blogLanguages
    .filter((language) => hasPost(language, post))
    .map((language) => ({ hreflang: language.code, path: postPath(language, post), language }));

export const withDefault = (alternates) => {
  const fallback = alternates.find(({ hreflang }) => hreflang === DEFAULT);
  return fallback ? [...alternates, { hreflang: "x-default", path: fallback.path }] : alternates;
};
