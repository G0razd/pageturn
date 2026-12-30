import {
  blogLanguages,
  GUIDE_IDS,
  GUIDE_POSTS,
  GUIDES_UPDATED,
  guideSource,
  localizeLinks,
  pagePath,
  postPath,
  posts,
  SITE,
  siteAlternates,
  siteLanguages,
} from "./site-data.mjs";
import {
  breadcrumb,
  breadcrumbJsonLd,
  document,
  escapeHtml,
  faqHtml,
  faqJsonLd,
  linkLabel,
  switcher,
  writePage,
} from "./site-html.mjs";
import { writeSitemap } from "./sitemap.mjs";

const appJsonLd = (language) => ({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Pageturn",
  url: `${SITE}/`,
  inLanguage: language.code,
  author: { "@type": "Person", name: "G0razd", url: "https://github.com/G0razd" },
  applicationCategory: "BookApplication",
  operatingSystem: "Any (web browser)",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
});

const pageJsonLd = (language, guide, path) => ({
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: guide.title,
  description: guide.description,
  url: `${SITE}${path}`,
  inLanguage: language.code,
  dateModified: GUIDES_UPDATED,
});

const guidePage = (language, id) => {
  const { ui, guides } = language.site;
  const guide = guides[id];
  const path = pagePath(language.code, id);
  const body = localizeLinks(language.code, guideSource(language, id));
  const button = /<p><a class="button"[\s\S]*?<\/p>/.exec(body)?.[0];
  if (!button) throw new Error(`${language.code}/${id}: no button`);
  const alternates = siteAlternates(id);
  const trail = [
    { name: "Pageturn", path: "/" },
    { name: linkLabel(language.code, `/${id}/`), path },
  ];
  const related = guide.related
    .map(
      (href) =>
        `<li><a href="${pagePath(language.code, href.slice(1, -1))}">${escapeHtml(linkLabel(language.code, href))}</a></li>`,
    )
    .join("");
  const blog = blogLanguages.find(({ code }) => code === language.code);
  const articles = GUIDE_POSTS[id]
    .map((postId) => posts.find((post) => post.id === postId))
    .map(
      (post) =>
        `<li><a href="${postPath(blog, post)}">${escapeHtml(blog.meta.posts[post.id].title)}</a></li>`,
    )
    .join("");
  const main = `
${breadcrumb(ui.breadcrumb, trail)}
${switcher(ui.languages, language.code, alternates)}
${body}
<h2>${escapeHtml(ui.faq)}</h2>
${faqHtml(guide.faq)}
${button}
<h2>${escapeHtml(ui.related)}</h2>
<ul>${related}${articles}</ul>`;
  return document({
    language,
    path,
    title: guide.title,
    description: guide.description,
    type: "article",
    alternates,
    jsonLd: [
      pageJsonLd(language, guide, path),
      faqJsonLd(guide.faq),
      appJsonLd(language),
      breadcrumbJsonLd(trail),
    ],
    main,
    openReader: ui.openReader,
  });
};

for (const language of siteLanguages)
  for (const id of GUIDE_IDS) await writePage(pagePath(language.code, id), guidePage(language, id));
writeSitemap();
console.log(`wrote ${GUIDE_IDS.length} guides in ${siteLanguages.length} languages`);
