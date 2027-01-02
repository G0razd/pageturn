import { UNWRAPPED_TABLE_CSS } from "../book/layoutTables.ts";
import { withoutDeadAddresses } from "./bookCss.ts";
import { escapeHtml, styleText } from "./escape.ts";
import { htmlTag } from "./language.ts";
import { placeFinder, rewriteLinks, type FindPlace, type LinkPlace } from "./links.ts";
import { tocWithFallback, type ExportBook, type ExportTocItem } from "./model.ts";
import {
  blobImageUrls,
  bytesToDataUrl,
  dropSessionMedia,
  fetchImages,
  rewriteImageSources,
  withoutSvgPages,
} from "./images.ts";

const DEFAULT_CSS = `
body { max-width: 42em; margin: 2em auto; padding: 0 1em; --pt-font-size: 1.1rem; font: var(--pt-font-size)/1.6 Georgia, "Times New Roman", serif; color: #222; background: #fff; }
h1, h2, h3 { line-height: 1.25; }
img { max-width: 100%; height: auto; }
svg { max-width: 100%; }
blockquote { margin-left: 1.5em; padding-left: 1em; border-left: 3px solid #ccc; color: #444; }
.pt-title { text-align: center; margin-bottom: 0; }
.pt-author { text-align: center; margin-top: 0.25em; color: #555; }
.pt-cover { display: block; margin: 1.5em auto; max-height: 28em; }
.pt-toc { margin: 2em 0; }
.pt-chapter { margin-top: 3em; }
`;

const placeHref = ({ chapter, anchor }: LinkPlace) => `#${anchor ?? `ch-${chapter}`}`;

function tocMarkup(items: ExportTocItem[], find: FindPlace): string {
  if (!items.length) return "";
  const entries = items.map((item) => {
    const label = escapeHtml(item.label);
    const place = find(item.chapter, item.anchor);
    const link = place ? `<a href="${escapeHtml(placeHref(place))}">${label}</a>` : label;
    return `<li>${link}${tocMarkup(item.children, find)}</li>`;
  });
  return `<ol>${entries.join("")}</ol>`;
}

export async function buildHtmlDocument(source: ExportBook, signal?: AbortSignal): Promise<string> {
  const book = { ...source, chapters: dropSessionMedia(source.chapters) };
  const urls = book.chapters.flatMap((chapter) => blobImageUrls(chapter.html));
  if (book.coverUrl) urls.push(book.coverUrl);
  const images = await fetchImages(urls, signal);
  const resolve = (src: string) => {
    if (!src.startsWith("blob:")) return src;
    const image = images.get(src);
    return image ? bytesToDataUrl(image) : null;
  };
  const cover = book.coverUrl ? images.get(book.coverUrl) : undefined;
  const shown = book.chapters.map((chapter) =>
    cover && chapter.repeatsCover ? { ...chapter, html: withoutSvgPages(chapter.html) } : chapter,
  );
  const find = placeFinder(shown);
  const toc = tocWithFallback(book);
  const chapters = shown
    .map(
      (chapter, index) =>
        `<section class="pt-chapter book-content" id="ch-${index}">\n${rewriteLinks(rewriteImageSources(chapter.html, resolve), find, placeHref)}\n</section>`,
    )
    .join("\n");
  const css = `${DEFAULT_CSS}\n${UNWRAPPED_TABLE_CSS}\n${withoutDeadAddresses(book.css)}`;
  return [
    "<!DOCTYPE html>",
    htmlTag(book.language),
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(book.title)}</title>`,
    `<style>${styleText(css)}</style>`,
    "</head>",
    "<body>",
    `<h1 class="pt-title">${escapeHtml(book.title)}</h1>`,
    book.author ? `<p class="pt-author">${escapeHtml(book.author)}</p>` : "",
    cover ? `<img class="pt-cover" alt="" src="${bytesToDataUrl(cover)}">` : "",
    `<nav class="pt-toc">${tocMarkup(toc, find)}</nav>`,
    chapters,
    "</body>",
    "</html>",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}
