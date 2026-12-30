import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import {
  absolute,
  blogAlternates,
  blogLanguages,
  blogPath,
  DEFAULT,
  hasPost,
  localizeLinks,
  localizePath,
  postAlternates,
  postPath,
  posts,
  postSource,
  postUpdated,
  publicDir,
  SITE,
} from "./site-data.mjs";
import {
  breadcrumb,
  breadcrumbJsonLd,
  document,
  escapeHref,
  escapeHtml,
  switcher,
  writePage,
} from "./site-html.mjs";
import { writeSitemap } from "./sitemap.mjs";

const WORDS_PER_MINUTE = 220;
const AUTHOR = { "@type": "Organization", name: "Pageturn", url: `${SITE}/` };

const postById = new Map(posts.map((post) => [post.id, post]));
const english = blogLanguages.find(({ code }) => code === DEFAULT);
if (!english) throw new Error(`missing ${DEFAULT} blog source`);

const bodyOf = (language, post) => {
  const localized = localizeLinks(language.code, postSource(language, post));
  return localized.replace(/href="post:([a-z0-9-]+)"/g, (_, id) => {
    const target = postById.get(id);
    if (!target) throw new Error(`${language.code}/${post.id}: unknown post link ${id}`);
    const home = hasPost(language, target) ? language : english;
    return `href="${postPath(home, target)}"`;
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

const meta = (language, post, body) => {
  const ui = language.meta.ui;
  const minutes = ui.minRead.replace("{n}", String(readingMinutes(body)));
  return `<p class="post-meta">${escapeHtml(ui.byline)} · <time datetime="${post.date}">${humanDate(post.date, language.code)}</time> · ${escapeHtml(minutes)}</p>`;
};

const ctaBox = (href, label, text) =>
  `<aside class="cta-box"><p>${escapeHtml(text)}</p><p><a class="button" href="${escapeHref(href)}">${escapeHtml(label)}</a></p></aside>`;

const postPage = (language, post) => {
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
      return `<li><a href="${localizePath(language.code, href)}">${escapeHtml(label)}</a></li>`;
    })
    .join("");
  const relatedList = relatedHere
    .map((other) => {
      const text = language.meta.posts[other.id];
      return `<li><a href="${postPath(language, other)}">${escapeHtml(text.title)}</a><p>${escapeHtml(text.summary)}</p></li>`;
    })
    .join("");
  const alternates = postAlternates(post);
  const path = postPath(language, post);
  const trail = [
    { name: ui.home, path: "/" },
    { name: ui.blog, path: blogPath(language) },
    { name: local.title, path },
  ];
  const main = `
${breadcrumb(ui.breadcrumb, trail)}
${switcher(ui.languages, language.code, alternates)}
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
<p><a href="${blogPath(language)}">${escapeHtml(ui.allPosts)}</a></p>`;
  const url = absolute(path);
  return document({
    language,
    path,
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
        dateModified: postUpdated(post),
        author: AUTHOR,
        publisher: { ...AUTHOR, logo: { "@type": "ImageObject", url: `${SITE}/icon-512.png` } },
        image: `${SITE}/og-image.png`,
        mainEntityOfPage: url,
        url,
        wordCount: wordCount(body),
        inLanguage: language.code,
        isPartOf: { "@type": "Blog", name: language.meta.blog.name, url: absolute(blogPath(language)) },
      },
      breadcrumbJsonLd(trail),
    ],
    main,
    openReader: ui.openReader,
  });
};

const indexPage = (language) => {
  const blog = language.meta.blog;
  const ui = language.meta.ui;
  const alternates = blogAlternates();
  const trail = [
    { name: ui.home, path: "/" },
    { name: ui.blog, path: blogPath(language) },
  ];
  const cards = language.translated
    .map((post) => {
      const local = language.meta.posts[post.id];
      return `<li><h2><a href="${postPath(language, post)}">${escapeHtml(local.title)}</a></h2>${meta(language, post, bodyOf(language, post))}<p>${escapeHtml(local.summary)}</p></li>`;
    })
    .join("");
  const main = `
${breadcrumb(ui.breadcrumb, trail)}
${switcher(ui.languages, language.code, alternates)}
<h1>${escapeHtml(blog.heading)}</h1>
<p class="lead">${escapeHtml(blog.lead)}</p>
<p><a class="button" href="/">${escapeHtml(ui.openReader)}</a></p>
<ul class="post-list">${cards}</ul>`;
  return document({
    language,
    path: blogPath(language),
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
        url: absolute(blogPath(language)),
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
      breadcrumbJsonLd(trail),
    ],
    main,
    openReader: ui.openReader,
  });
};

const clearOutput = () => {
  for (const language of blogLanguages) {
    rmSync(join(publicDir, blogPath(language)), { recursive: true, force: true });
    const parent = join(publicDir, language.code);
    if (language.code !== DEFAULT && existsSync(parent) && readdirSync(parent).length === 0)
      rmSync(parent, { recursive: true });
  }
};

clearOutput();
let count = 0;
for (const language of blogLanguages) {
  await writePage(blogPath(language), indexPage(language));
  for (const post of language.translated) await writePage(postPath(language, post), postPage(language, post));
  count += language.translated.length + 1;
}
writeSitemap();
console.log(`wrote ${count} blog pages in ${blogLanguages.length} languages`);
