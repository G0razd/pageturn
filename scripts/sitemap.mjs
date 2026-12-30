import { writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  absolute,
  blogAlternates,
  blogLanguages,
  blogPath,
  converterUpdated,
  GUIDE_IDS,
  GUIDES_UPDATED,
  HOME_UPDATED,
  HUB,
  newestUpdate,
  pagePath,
  pairId,
  pairs,
  postAlternates,
  postPath,
  postUpdated,
  publicDir,
  siteAlternates,
  siteLanguages,
  withDefault,
} from "./site-data.mjs";

const entry = ({ path, lastmod, alternates = [] }) => {
  const links = withDefault(alternates)
    .map(
      (alternate) =>
        `    <xhtml:link rel="alternate" hreflang="${alternate.hreflang}" href="${absolute(alternate.path)}" />\n`,
    )
    .join("");
  return `  <url>\n    <loc>${absolute(path)}</loc>\n${links}    <lastmod>${lastmod}</lastmod>\n  </url>\n`;
};

const sitePages = ({ code }) =>
  [
    ...GUIDE_IDS.map((id) => ({ id, lastmod: GUIDES_UPDATED })),
    ...[HUB, ...pairs.map(pairId)].map((id) => ({ id, lastmod: converterUpdated })),
  ].map(({ id, lastmod }) => ({ path: pagePath(code, id), lastmod, alternates: siteAlternates(id) }));

const blogPages = (language) => [
  { path: blogPath(language), lastmod: newestUpdate(language), alternates: blogAlternates() },
  ...language.translated.map((post) => ({
    path: postPath(language, post),
    lastmod: postUpdated(post),
    alternates: postAlternates(post),
  })),
];

export const writeSitemap = () => {
  const entries = [
    { path: "/", lastmod: HOME_UPDATED },
    ...siteLanguages.flatMap(sitePages),
    ...blogLanguages.flatMap(blogPages),
  ];
  writeFileSync(
    join(publicDir, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.map(entry).join("")}</urlset>\n`,
  );
};
