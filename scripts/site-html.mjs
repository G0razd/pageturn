import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { format, resolveConfig } from "prettier";
import {
  absolute,
  DEFAULT,
  localizePath,
  publicDir,
  SITE,
  siteLanguages,
  withDefault,
  pairId,
  pairs,
} from "./site-data.mjs";

const REPOSITORY = "https://github.com/G0razd/pageturn";
const REQUEST = `${REPOSITORY}/issues/new?labels=enhancement&amp;title=Feature%20request%3A%20`;

export const escapeHtml = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
export const escapeHref = (href) => href.replaceAll("&", "&amp;");

const siteOf = (code) =>
  siteLanguages.find((language) => language.code === code) ??
  siteLanguages.find((language) => language.code === DEFAULT);

export const footer = (code) => {
  const language = siteOf(code);
  const { footer: text } = language.site;
  const links = Object.entries(text.links)
    .map(([href, label]) => `<a href="${localizePath(language.code, href)}">${escapeHtml(label)}</a>`)
    .join("\n");
  return `<footer class="site-footer">
<nav aria-label="${escapeHtml(text.nav)}">
${links}
</nav>
<p>${escapeHtml(text.madeBy)} <a href="https://github.com/G0razd">G0razd</a> · <a href="${REPOSITORY}">${escapeHtml(text.source)}</a> · <a href="${REQUEST}">${escapeHtml(text.request)}</a></p>
<p>${escapeHtml(text.closing)}</p>
</footer>`;
};

const pairLabels = (language) =>
  new Map(pairs.map((pair) => [`/${pairId(pair)}/`, pairLabel(language, pair)]));

export const pairLabel = ({ converter: { formats, ui } }, { from, to }) =>
  ui.pairLabel.replace("{from}", formats[from]).replace("{to}", formats[to]);

export const linkLabel = (code, href) => {
  const language = siteOf(code);
  const label = language.site.footer.links[href] ?? pairLabels(language).get(href);
  if (!label) throw new Error(`${code}: no label for ${href}`);
  return label;
};

export const faqJsonLd = (faq) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map(({ q, a }) => ({
    "@type": "Question",
    name: q,
    acceptedAnswer: { "@type": "Answer", text: a },
  })),
});

export const faqHtml = (faq) =>
  faq.map(({ q, a }) => `<h3>${escapeHtml(q)}</h3><p>${escapeHtml(a)}</p>`).join("\n");

export const breadcrumbJsonLd = (trail) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: trail.map(({ name, path }, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name,
    item: absolute(path),
  })),
});

export const breadcrumb = (label, trail) => {
  const parts = trail.map(({ name, path }, index) =>
    index < trail.length - 1
      ? `<a href="${path}">${escapeHtml(name)}</a>`
      : `<span aria-current="page">${escapeHtml(name)}</span>`,
  );
  return `<nav class="breadcrumb" aria-label="${escapeHtml(label)}">${parts.join(" › ")}</nav>`;
};

export const switcher = (label, code, alternates) => {
  if (alternates.length < 2) return "";
  const items = alternates
    .map(({ hreflang, path, language }) =>
      hreflang === code
        ? `<li><span aria-current="true">${escapeHtml(language.name)}</span></li>`
        : `<li><a href="${path}" hreflang="${hreflang}" lang="${hreflang}">${escapeHtml(language.name)}</a></li>`,
    )
    .join("");
  return `<nav class="language-switcher" aria-label="${escapeHtml(label)}"><span>${escapeHtml(label)}:</span><ul>${items}</ul></nav>`;
};

export const document = ({
  language,
  path,
  title,
  description,
  type,
  alternates,
  jsonLd,
  main,
  openReader,
}) => {
  const url = absolute(path);
  const links = withDefault(alternates)
    .map(
      (alternate) =>
        `<link rel="alternate" hreflang="${alternate.hreflang}" href="${absolute(alternate.path)}" />`,
    )
    .join("\n");
  const dir = language.dir === "rtl" ? ' dir="rtl"' : "";
  return `<!doctype html>
<html lang="${language.code}"${dir}>
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<link rel="canonical" href="${url}" />
${links}
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta name="theme-color" content="#1d1915" />
<meta property="og:type" content="${type}" />
<meta property="og:site_name" content="Pageturn" />
<meta property="og:locale" content="${language.code}" />
<meta property="og:title" content="${escapeHtml(title)}" />
<meta property="og:description" content="${escapeHtml(description)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${SITE}/og-image.png" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${escapeHtml(title)}" />
<meta name="twitter:description" content="${escapeHtml(description)}" />
<meta name="twitter:image" content="${SITE}/og-image.png" />
<link rel="stylesheet" href="/seo.css" />
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<header class="site-header"><a class="brand" href="${localizePath(language.code, "/about/")}">Pageturn</a><a class="button small" href="/">${escapeHtml(openReader)}</a></header>
<main>${main}</main>
${footer(language.code)}
</body>
</html>
`;
};

export const writeHtml = async (file, html) => {
  const config = (await resolveConfig(file)) ?? {};
  writeFileSync(file, await format(html, { ...config, filepath: file }));
};

export const writePage = async (path, html) => {
  const dir = join(publicDir, path);
  mkdirSync(dir, { recursive: true });
  await writeHtml(join(dir, "index.html"), html);
};
