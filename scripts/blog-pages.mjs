import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");
const sourceDir = join(root, "scripts", "blog");
const SITE = "https://pageturn-ebook-reader.vercel.app";
const BLOG = "blog";
const FOOTER_LINK = '<a href="/blog/">Blog</a>';
const FOOTER_ANCHOR = '<a href="/about/">About</a>';
const WORDS_PER_MINUTE = 220;
const XHTML_NS = 'xmlns:xhtml="http://www.w3.org/1999/xhtml"';
const AUTHOR = { "@type": "Organization", name: "Pageturn", url: `${SITE}/` };

const shared = JSON.parse(readFileSync(join(root, "scripts", "blog-posts.json"), "utf8"));
const DEFAULT = shared.defaultLanguage;
const postsInOrder = shared.posts
  .map((post, order) => ({ ...post, order }))
  .sort((a, b) => b.date.localeCompare(a.date) || a.order - b.order);
const postById = new Map(postsInOrder.map((post) => [post.id, post]));

const languages = shared.languages
  .filter((language) => existsSync(join(sourceDir, language.code, "meta.json")))
  .map((language) => {
    const meta = JSON.parse(readFileSync(join(sourceDir, language.code, "meta.json"), "utf8"));
    const translated = postsInOrder.filter(
      (post) => meta.posts[post.id] && existsSync(join(sourceDir, language.code, `${post.id}.html`)),
    );
    return { ...language, meta, translated };
  });
const byCode = new Map(languages.map((language) => [language.code, language]));
if (!byCode.has(DEFAULT)) throw new Error(`missing ${DEFAULT} blog source`);

const escapeHtml = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const escapeHref = (href) => href.replaceAll("&", "&amp;");

const indexPath = (language) => (language.code === DEFAULT ? `${BLOG}/` : `${language.code}/${BLOG}/`);
const hasPost = (language, post) => language.translated.includes(post);
const postPath = (language, post) => `${indexPath(language)}${language.meta.posts[post.id].slug}/`;
const absolute = (path) => `${SITE}/${path}`;

const bodyOf = (language, post) => {
  const raw = readFileSync(join(sourceDir, language.code, `${post.id}.html`), "utf8").trim();
  return raw.replace(/href="post:([a-z0-9-]+)"/g, (_, id) => {
    const target = postById.get(id);
    if (!target) throw new Error(`${language.code}/${post.id}: unknown post link ${id}`);
    const home = hasPost(language, target) ? language : byCode.get(DEFAULT);
    return `href="/${postPath(home, target)}"`;
  });
};
const wordCount = (html) =>
  html
    .replace(/<[^>]+>/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
const readingMinutes = (html) => Math.max(1, Math.round(wordCount(html) / WORDS_PER_MINUTE));
const humanDate = (iso, code) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(code === DEFAULT ? "en-GB" : code, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

const readFooter = () => {
  const about = readFileSync(join(publicDir, "about", "index.html"), "utf8");
  const start = about.indexOf('<footer class="site-footer">');
  const end = about.indexOf("</footer>") + "</footer>".length;
  return about.slice(start, end);
};

const alternatesFor = (pathOf) =>
  languages.flatMap((language) => {
    const path = pathOf(language);
    return path ? [{ hreflang: language.code, href: absolute(path), language }] : [];
  });
const withDefault = (alternates) => {
  const fallback = alternates.find((alternate) => alternate.hreflang === DEFAULT);
  return fallback ? [...alternates, { hreflang: "x-default", href: fallback.href }] : alternates;
};

const switcher = (language, alternates) => {
  if (alternates.length < 2) return "";
  const items = alternates
    .map((alternate) =>
      alternate.language === language
        ? `<li><span aria-current="true">${escapeHtml(alternate.language.name)}</span></li>`
        : `<li><a href="${new URL(alternate.href).pathname}" hreflang="${alternate.hreflang}" lang="${alternate.hreflang}">${escapeHtml(alternate.language.name)}</a></li>`,
    )
    .join("");
  return `<nav class="language-switcher" aria-label="${escapeHtml(language.meta.ui.languages)}"><span>${escapeHtml(language.meta.ui.languages)}:</span><ul>${items}</ul></nav>`;
};

const document = ({ language, path, title, description, type, alternates, jsonLd, main, footer }) => {
  const url = absolute(path);
  const links = withDefault(alternates)
    .map((alternate) => `<link rel="alternate" hreflang="${alternate.hreflang}" href="${alternate.href}" />`)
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
<header class="site-header"><a class="brand" href="/about/">Pageturn</a><a class="button small" href="/">${escapeHtml(language.meta.ui.openReader)}</a></header>
<main>${main}</main>
${footer}
</body>
</html>
`;
};

const breadcrumbJsonLd = (items) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: items.map(({ name, url }, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name,
    item: url,
  })),
});

const breadcrumb = (language, trail) => {
  const parts = trail.map(({ name, href }) =>
    href
      ? `<a href="${href}">${escapeHtml(name)}</a>`
      : `<span aria-current="page">${escapeHtml(name)}</span>`,
  );
  return `<nav class="breadcrumb" aria-label="${escapeHtml(language.meta.ui.breadcrumb)}">${parts.join(" › ")}</nav>`;
};

const meta = (language, post, body) => {
  const ui = language.meta.ui;
  const minutes = ui.minRead.replace("{n}", String(readingMinutes(body)));
  return `<p class="post-meta">${escapeHtml(ui.byline)} · <time datetime="${post.date}">${humanDate(post.date, language.code)}</time> · ${escapeHtml(minutes)}</p>`;
};

const ctaBox = (href, label, text) =>
  `<aside class="cta-box"><p>${escapeHtml(text)}</p><p><a class="button" href="${escapeHref(href)}">${escapeHtml(label)}</a></p></aside>`;

const postPage = (language, post, footer) => {
  const local = language.meta.posts[post.id];
  const ui = language.meta.ui;
  const body = bodyOf(language, post);
  const related = post.related.map((id) => {
    const other = postById.get(id);
    if (!other || other === post) throw new Error(`${post.id}: unknown related post ${id}`);
    return other;
  });
  const relatedHere = related.filter((other) => hasPost(language, other));
  const guides = post.guides
    .map((href) => {
      const label = language.meta.guides[href];
      if (!label) throw new Error(`${language.code}: no guide label for ${href}`);
      return `<li><a href="${escapeHref(href)}">${escapeHtml(label)}</a></li>`;
    })
    .join("");
  const relatedList = relatedHere
    .map((other) => {
      const text = language.meta.posts[other.id];
      return `<li><a href="/${postPath(language, other)}">${escapeHtml(text.title)}</a><p>${escapeHtml(text.summary)}</p></li>`;
    })
    .join("");
  const alternates = alternatesFor((other) => (hasPost(other, post) ? postPath(other, post) : null));
  const main = `
${breadcrumb(language, [
  { name: ui.home, href: "/" },
  { name: ui.blog, href: `/${indexPath(language)}` },
  { name: local.title },
])}
${switcher(language, alternates)}
<article>
<h1>${escapeHtml(local.title)}</h1>
${meta(language, post, body)}
<p class="lead">${escapeHtml(local.summary)}</p>
${ctaBox(post.cta, local.ctaLabel, local.ctaText)}
${body}
${ctaBox(post.cta, local.ctaLabel, language.meta.blog.closing)}
</article>
<h2>${escapeHtml(ui.guides)}</h2>
<ul>${guides}</ul>
${relatedList ? `<h2>${escapeHtml(ui.related)}</h2>\n<ul class="post-list related">${relatedList}</ul>` : ""}
<p><a href="/${indexPath(language)}">${escapeHtml(ui.allPosts)}</a></p>`;
  const url = absolute(postPath(language, post));
  return document({
    language,
    path: postPath(language, post),
    title: local.title,
    description: local.description,
    type: "article",
    alternates,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: local.title,
        description: local.description,
        datePublished: post.date,
        dateModified: post.date,
        author: AUTHOR,
        publisher: { ...AUTHOR, logo: { "@type": "ImageObject", url: `${SITE}/icon-512.png` } },
        image: `${SITE}/og-image.png`,
        mainEntityOfPage: url,
        url,
        wordCount: wordCount(body),
        inLanguage: language.code,
        isPartOf: { "@type": "Blog", name: language.meta.blog.name, url: absolute(indexPath(language)) },
      },
      breadcrumbJsonLd([
        { name: ui.home, url: `${SITE}/` },
        { name: ui.blog, url: absolute(indexPath(language)) },
        { name: local.title, url },
      ]),
    ],
    main,
    footer,
  });
};

const indexPage = (language, footer) => {
  const blog = language.meta.blog;
  const ui = language.meta.ui;
  const alternates = alternatesFor((other) => indexPath(other));
  const cards = language.translated
    .map((post) => {
      const local = language.meta.posts[post.id];
      return `<li><h2><a href="/${postPath(language, post)}">${escapeHtml(local.title)}</a></h2>${meta(language, post, bodyOf(language, post))}<p>${escapeHtml(local.summary)}</p></li>`;
    })
    .join("");
  const main = `
${breadcrumb(language, [{ name: ui.home, href: "/" }, { name: ui.blog }])}
${switcher(language, alternates)}
<h1>${escapeHtml(blog.heading)}</h1>
<p class="lead">${escapeHtml(blog.lead)}</p>
<p><a class="button" href="/">${escapeHtml(ui.openReader)}</a></p>
<ul class="post-list">${cards}</ul>`;
  return document({
    language,
    path: indexPath(language),
    title: blog.title,
    description: blog.description,
    type: "website",
    alternates,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Blog",
        name: blog.name,
        description: blog.description,
        url: absolute(indexPath(language)),
        inLanguage: language.code,
        publisher: AUTHOR,
        blogPost: language.translated.map((post) => ({
          "@type": "BlogPosting",
          headline: language.meta.posts[post.id].title,
          description: language.meta.posts[post.id].description,
          datePublished: post.date,
          url: absolute(postPath(language, post)),
          author: AUTHOR,
          inLanguage: language.code,
        })),
      },
      breadcrumbJsonLd([
        { name: ui.home, url: `${SITE}/` },
        { name: ui.blog, url: absolute(indexPath(language)) },
      ]),
    ],
    main,
    footer,
  });
};

const writePage = async (path, html) => {
  const dir = join(publicDir, path);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "index.html");
  const config = (await resolveConfig(file)) ?? {};
  writeFileSync(file, await format(html, { ...config, filepath: file }));
};

const clearOutput = () => {
  for (const language of shared.languages) {
    const dir = join(publicDir, language.code === DEFAULT ? BLOG : join(language.code, BLOG));
    rmSync(dir, { recursive: true, force: true });
    const parent = join(publicDir, language.code);
    if (language.code !== DEFAULT && existsSync(parent) && readdirSync(parent).length === 0)
      rmSync(parent, { recursive: true });
  }
};

const addFooterLink = () => {
  for (const entry of readdirSync(publicDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === BLOG) continue;
    const path = join(publicDir, entry.name, "index.html");
    if (!existsSync(path)) continue;
    const html = readFileSync(path, "utf8");
    const footerStart = html.indexOf('<footer class="site-footer">');
    if (footerStart < 0 || html.includes(FOOTER_LINK) || !html.includes(FOOTER_ANCHOR)) continue;
    const anchorAt = html.indexOf(FOOTER_ANCHOR, footerStart);
    const lineStart = html.lastIndexOf("\n", anchorAt) + 1;
    const indent = html.slice(lineStart, anchorAt);
    const eol = html.includes("\r\n") ? "\r\n" : "\n";
    writeFileSync(path, html.slice(0, lineStart) + indent + FOOTER_LINK + eol + html.slice(lineStart));
  }
};

const sitemapEntry = (path, lastmod, changefreq, priority, alternates) => {
  const links = withDefault(alternates)
    .map(
      (alternate) =>
        `    <xhtml:link rel="alternate" hreflang="${alternate.hreflang}" href="${alternate.href}" />\n`,
    )
    .join("");
  return `  <url>\n    <loc>${absolute(path)}</loc>\n${links}    <lastmod>${lastmod}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>\n`;
};

const updateSitemap = () => {
  const path = join(publicDir, "sitemap.xml");
  const raw = readFileSync(path, "utf8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const text = raw.replaceAll("\r\n", "\n");
  const isBlogUrl = (block) => /<loc>[^<]*\/blog\//.test(block);
  const blocks = text.match(/ {2}<url>[\s\S]*?<\/url>\n/g) ?? [];
  const firstBlog = blocks.findIndex(isBlogUrl);
  const kept = blocks.filter((block) => !isBlogUrl(block));
  const newest = postsInOrder[0].date;
  const indexAlternates = alternatesFor((other) => indexPath(other));
  const added = languages.flatMap((language) => [
    sitemapEntry(indexPath(language), newest, "weekly", "0.7", indexAlternates),
    ...language.translated.map((post) =>
      sitemapEntry(
        postPath(language, post),
        post.date,
        "monthly",
        "0.6",
        alternatesFor((other) => (hasPost(other, post) ? postPath(other, post) : null)),
      ),
    ),
  ]);
  kept.splice(firstBlog < 0 ? kept.length : firstBlog, 0, ...added);
  let head = text.slice(0, text.indexOf(blocks[0]));
  if (!head.includes(XHTML_NS)) head = head.replace(/<urlset([^>]*)>/, `<urlset$1 ${XHTML_NS}>`);
  const output = `${head}${kept.join("")}</urlset>\n`;
  writeFileSync(path, output.replaceAll("\n", eol));
};

addFooterLink();
const footer = readFooter();
clearOutput();
let count = 0;
for (const language of languages) {
  await writePage(indexPath(language), indexPage(language, footer));
  for (const post of language.translated)
    await writePage(postPath(language, post), postPage(language, post, footer));
  count += language.translated.length + 1;
}
updateSitemap();
console.log(`wrote ${count} blog pages in ${languages.length} languages`);
