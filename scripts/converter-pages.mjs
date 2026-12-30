import {
  absolute,
  converterUpdated,
  HUB,
  pagePath,
  pairId,
  pairs,
  READERS,
  siteAlternates,
  siteLanguages,
} from "./site-data.mjs";
import {
  breadcrumb,
  breadcrumbJsonLd,
  document,
  escapeHref,
  escapeHtml,
  faqHtml,
  faqJsonLd,
  linkLabel,
  pairLabel,
  switcher,
  writePage,
} from "./site-html.mjs";
import { writeSitemap } from "./sitemap.mjs";

const RELATED_COUNT = 3;

const related = (pair) => {
  const others = pairs.filter((other) => other !== pair);
  const picks = [
    ...others.filter((other) => other.from === pair.from),
    ...others.filter((other) => other.to === pair.to),
    ...others.filter((other) => other.from === pair.to || other.to === pair.from),
    ...others,
  ];
  return [...new Set(picks)].slice(0, RELATED_COUNT);
};

const howToJsonLd = (name, steps) => ({
  "@context": "https://schema.org",
  "@type": "HowTo",
  name,
  step: steps.map((text, index) => ({
    "@type": "HowToStep",
    position: index + 1,
    name: text.split(/[.,]/)[0],
    text,
  })),
});

const pageJsonLd = (language, { path, title, description }) => ({
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: title,
  description,
  url: absolute(path),
  inLanguage: language.code,
  dateModified: converterUpdated,
});

const listItems = (items) => items.map((item) => `<li>${escapeHtml(item)}</li>`).join("");
const list = (items) => `<ul>${listItems(items)}</ul>`;
const orderedList = (items) => `<ol>${listItems(items)}</ol>`;
const link = (path, label) => `<li><a href="${path}">${escapeHtml(label)}</a></li>`;

const page = ({ language, id, title, description, faq, howTo, trail, main }) => {
  const { ui } = language.site;
  const path = pagePath(language.code, id);
  const alternates = siteAlternates(id);
  return document({
    language,
    path,
    title,
    description,
    type: "article",
    alternates,
    jsonLd: [
      pageJsonLd(language, { path, title, description }),
      faqJsonLd(faq),
      howToJsonLd(howTo.name, howTo.steps),
      breadcrumbJsonLd(trail),
    ],
    main: `${breadcrumb(ui.breadcrumb, trail)}\n${switcher(ui.languages, language.code, alternates)}${main}`,
    openReader: ui.openReader,
  });
};

const homeCrumb = { name: "Pageturn", path: "/" };
const hubCrumb = ({ code }) => ({ name: linkLabel(code, `/${HUB}/`), path: pagePath(code, HUB) });

const pairPage = (language, pair) => {
  const { formats, ui, pairs: texts } = language.converter;
  const id = pairId(pair);
  const content = texts.find((candidate) => pairId(candidate) === id);
  if (!content) throw new Error(`${language.code}: no text for ${id}`);
  const fill = (text) => text.replaceAll("{from}", formats[pair.from]).replaceAll("{to}", formats[pair.to]);
  const steps = [...ui.steps.map((step) => fill(step)), ui.save[pair.to]];
  const button = `<p><a class="button" href="${escapeHref(`/#/convert?from=${pair.from}&to=${pair.to}`)}">${escapeHtml(fill(ui.button))}</a></p>`;
  const relatedLinks = related(pair)
    .map((other) => link(pagePath(language.code, pairId(other)), pairLabel(language, other)))
    .join("");
  const reader = READERS[pair.from];
  const main = `
<h1>${escapeHtml(fill(ui.pairHeading))}</h1>
<p class="lead">${escapeHtml(content.lead)}</p>
${button}
<p class="note">${escapeHtml(fill(ui.note))}</p>
<h2>${escapeHtml(fill(ui.why))}</h2>
${content.body.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}
<h2>${escapeHtml(ui.carries)}</h2>
${list(content.carries)}
<h2>${escapeHtml(ui.limits)}</h2>
${list(content.limits)}
<h2>${escapeHtml(fill(ui.howTo))}</h2>
${orderedList(steps)}
${button}
<h2>${escapeHtml(language.site.ui.faq)}</h2>
${faqHtml(content.faq)}
<h2>${escapeHtml(language.site.ui.related)}</h2>
<ul>
${link(pagePath(language.code, HUB), linkLabel(language.code, `/${HUB}/`))}
${relatedLinks}
${reader ? link(pagePath(language.code, reader), linkLabel(language.code, `/${reader}/`)) : ""}
</ul>`;
  return page({
    language,
    id,
    title: fill(ui.pairTitle),
    description: content.description,
    faq: content.faq,
    howTo: { name: fill(ui.howTo), steps },
    trail: [
      homeCrumb,
      hubCrumb(language),
      { name: pairLabel(language, pair), path: pagePath(language.code, id) },
    ],
    main,
  });
};

const hubPage = (language) => {
  const { hub } = language.converter;
  const grid = pairs
    .map((pair) => link(pagePath(language.code, pairId(pair)), pairLabel(language, pair)))
    .join("");
  const button = `<p><a class="button" href="/#/convert">${escapeHtml(hub.button)}</a></p>`;
  const main = `
<h1>${escapeHtml(hub.heading)}</h1>
<p class="lead">${escapeHtml(hub.lead)}</p>
${button}
<p class="note">${escapeHtml(hub.note)}</p>
<h2>${escapeHtml(hub.pick)}</h2>
<ul class="pair-grid">${grid}</ul>
<h2>${escapeHtml(hub.howTo)}</h2>
${orderedList(hub.steps)}
${hub.sections.map(({ heading, text }) => `<h2>${escapeHtml(heading)}</h2><p>${escapeHtml(text)}</p>`).join("\n")}
<h2>${escapeHtml(language.site.ui.faq)}</h2>
${faqHtml(hub.faq)}
${button}
<h2>${escapeHtml(language.site.ui.related)}</h2>
<ul>${hub.related.map((href) => link(pagePath(language.code, href.slice(1, -1)), linkLabel(language.code, href))).join("")}</ul>`;
  return page({
    language,
    id: HUB,
    title: hub.title,
    description: hub.description,
    faq: hub.faq,
    howTo: { name: hub.howToName, steps: hub.steps },
    trail: [homeCrumb, hubCrumb(language)],
    main,
  });
};

for (const language of siteLanguages) {
  await writePage(pagePath(language.code, HUB), hubPage(language));
  for (const pair of pairs) await writePage(pagePath(language.code, pairId(pair)), pairPage(language, pair));
}
writeSitemap();
console.log(`wrote ${pairs.length + 1} converter pages in ${siteLanguages.length} languages`);
