import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");
const SITE = "https://pageturn-ebook-reader.vercel.app";
const HUB = "convert";
const FOOTER_LINK = '<a href="/convert/">E-book converter</a>';
const FOOTER_ANCHOR = '<a href="/about/">About</a>';
const RELATED_COUNT = 3;

const data = JSON.parse(readFileSync(join(root, "scripts", "converter-pages.json"), "utf8"));
const names = data.formats;
const slugOf = (pair) => `${pair.from}-to-${pair.to}`;
const pairSlugs = new Set(data.pairs.map(slugOf));

const escapeHtml = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const SAVE_STEP = {
  epub: "Save the EPUB when it is ready. It opens in Kobo, Apple Books and most e-book apps.",
  pdf: "When the print window opens, set the destination to Save as PDF and press Save.",
  txt: "Save the text file, or press Copy all text to keep the book on your clipboard.",
  md: "Save the Markdown file and open it in any notes app or editor.",
  html: "Save the HTML file and open it in any browser, online or offline.",
};

const related = (pair) => {
  const others = data.pairs.filter((other) => other !== pair);
  const picks = [
    ...others.filter((other) => other.from === pair.from),
    ...others.filter((other) => other.to === pair.to),
    ...others.filter((other) => other.from === pair.to || other.to === pair.from),
    ...others,
  ];
  return [...new Set(picks)].slice(0, RELATED_COUNT);
};

const faqJsonLd = (faq) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faq.map(({ q, a }) => ({
    "@type": "Question",
    name: q,
    acceptedAnswer: { "@type": "Answer", text: a },
  })),
});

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

const list = (items) => `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
const orderedList = (items) => `<ol>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>`;
const faqHtml = (faq) => faq.map(({ q, a }) => `<h3>${escapeHtml(q)}</h3><p>${escapeHtml(a)}</p>`).join("");

const readFooter = () => {
  const about = readFileSync(join(publicDir, "about", "index.html"), "utf8");
  const start = about.indexOf('<footer class="site-footer">');
  const end = about.indexOf("</footer>") + "</footer>".length;
  return about.slice(start, end);
};

const document = ({ slug, title, description, jsonLd, main, footer }) => {
  const url = `${SITE}/${slug}/`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<link rel="canonical" href="${url}" />
<link rel="icon" href="/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta name="theme-color" content="#1d1915" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="Pageturn" />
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
<header class="site-header"><a class="brand" href="/${HUB}/">Pageturn</a><a class="button small" href="/">Open the reader</a></header>
<main>${main}</main>
${footer}
</body>
</html>
`;
};

const pairPage = (pair, footer) => {
  const from = names[pair.from];
  const to = names[pair.to];
  const slug = slugOf(pair);
  const cta = `/#/convert?from=${pair.from}&to=${pair.to}`;
  const button = `<p><a class="button" href="${cta.replace("&", "&amp;")}">Convert ${from} to ${to}</a></p>`;
  const steps = [
    `Open the converter and drop your ${from} file on it, or choose it from your device.`,
    `Choose ${to} as the target format.`,
    SAVE_STEP[pair.to],
  ];
  const relatedLinks = related(pair)
    .map((other) => `<li><a href="/${slugOf(other)}/">${names[other.from]} to ${names[other.to]}</a></li>`)
    .join("");
  const main = `
<h1>Convert ${from} to ${to} in your browser</h1>
<p class="lead">${escapeHtml(pair.lead)}</p>
${button}
<p class="note">Your ${from} file is converted inside your browser and is never uploaded. Free, no account.</p>
<h2>Why turn ${from} into ${to}</h2>
${pair.body.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}
<h2>What carries over</h2>
${list(pair.carries)}
<h2>Limits to know about</h2>
${list(pair.limits)}
<h2>How to convert ${from} to ${to}</h2>
${orderedList(steps)}
${button}
<h2>Frequently asked questions</h2>
${faqHtml(pair.faq)}
<h2>Related pages</h2>
<ul>
<li><a href="/${HUB}/">All e-book converters</a></li>
${relatedLinks}
</ul>`;
  return document({
    slug,
    title: `Convert ${from} to ${to} Online — Free, Private`,
    description: pair.description,
    jsonLd: [faqJsonLd(pair.faq), howToJsonLd(`How to convert ${from} to ${to}`, steps)],
    main,
    footer,
  });
};

const hubPage = (footer) => {
  const hub = data.hub;
  const steps = [
    "Pick the conversion you need below, or open the converter and drop a file on it.",
    "Choose the target format.",
    "Save the result. For PDF, set the destination to Save as PDF in the print window.",
  ];
  const grid = data.pairs
    .map((pair) => `<li><a href="/${slugOf(pair)}/">${names[pair.from]} to ${names[pair.to]}</a></li>`)
    .join("");
  const readable = [
    "mobi",
    "azw",
    "azw3",
    "prc",
    "epub",
    "fb2",
    "fbz",
    "pdf",
    "djvu",
    "cbz",
    "cbr",
    "txt",
    "html",
  ];
  const writable = ["epub", "pdf", "txt", "md", "html"];
  const main = `
<h1>Free e-book converter in your browser</h1>
<p class="lead">${escapeHtml(hub.lead)}</p>
<p><a class="button" href="/#/convert">Open the converter</a></p>
<p class="note">Your file is converted inside your browser and is never uploaded.</p>
<h2>Pick a conversion</h2>
<ul class="pair-grid">${grid}</ul>
<h2>How it works</h2>
${orderedList(steps)}
<h2>Private by design</h2>
<p>Reading and writing run as code in your browser tab. There is no upload step and no server that could keep a copy of your book, so a conversion works offline once the page has loaded and leaves nothing behind.</p>
<h2>Formats</h2>
<p>It reads ${readable.map((id) => names[id]).join(", ")}. It writes ${writable.map((id) => names[id]).join(", ")}, and can copy all text of a book to the clipboard. It does not write MOBI or AZW3; for a Kindle, convert to EPUB and use Send to Kindle.</p>
<h2>Frequently asked questions</h2>
${faqHtml(hub.faq)}
<p><a class="button" href="/#/convert">Open the converter</a></p>
<h2>Related pages</h2>
<ul>
<li><a href="/mobi-reader/">MOBI reader</a></li>
<li><a href="/epub-reader/">EPUB reader</a></li>
<li><a href="/about/">About Pageturn</a></li>
</ul>`;
  return document({
    slug: HUB,
    title: hub.title,
    description: hub.description,
    jsonLd: [faqJsonLd(hub.faq), howToJsonLd("How to convert an e-book in your browser", steps)],
    main,
    footer,
  });
};

const writePage = async (slug, html) => {
  const dir = join(publicDir, slug);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "index.html");
  const config = (await resolveConfig(path)) ?? {};
  writeFileSync(path, await format(html, { ...config, filepath: path }));
};

const addFooterLink = () => {
  for (const entry of readdirSync(publicDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === HUB || pairSlugs.has(entry.name)) continue;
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

const updateSitemap = () => {
  const path = join(publicDir, "sitemap.xml");
  const raw = readFileSync(path, "utf8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const text = raw.replaceAll("\r\n", "\n");
  const isConverterUrl = (block) => {
    const slug = /<loc>[^<]*\/([^/<]+)\/<\/loc>/.exec(block)?.[1];
    return slug === HUB || pairSlugs.has(slug);
  };
  const blocks = text.match(/ {2}<url>[\s\S]*?<\/url>\n/g) ?? [];
  const firstConverter = blocks.findIndex(isConverterUrl);
  const kept = blocks.filter((block) => !isConverterUrl(block));
  const lastmod = /<lastmod>(.*?)<\/lastmod>/.exec(text)?.[1] ?? new Date().toISOString().slice(0, 10);
  const entry = (slug, priority) =>
    `  <url>\n    <loc>${SITE}/${slug}/</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${priority}</priority>\n  </url>\n`;
  const added = [entry(HUB, "0.9"), ...data.pairs.map((pair) => entry(slugOf(pair), "0.7"))];
  const head = text.slice(0, text.indexOf(blocks[0]));
  kept.splice(firstConverter < 0 ? kept.length : firstConverter, 0, ...added);
  const output = `${head}${kept.join("")}</urlset>\n`;
  writeFileSync(path, output.replaceAll("\n", eol));
};

addFooterLink();
const footer = readFooter();
await writePage(HUB, hubPage(footer));
for (const pair of data.pairs) await writePage(slugOf(pair), pairPage(pair, footer));
updateSitemap();
console.log(`wrote ${data.pairs.length + 1} converter pages`);
