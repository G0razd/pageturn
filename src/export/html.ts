import { escapeHtml } from "./escape.ts";
import type { ExportBook, ExportTocItem } from "./model.ts";
import { blobImageUrls, bytesToDataUrl, fetchImages, rewriteImageSources } from "./images.ts";

const DEFAULT_CSS = `
body { max-width: 42em; margin: 2em auto; padding: 0 1em; font: 1.1rem/1.6 Georgia, "Times New Roman", serif; color: #222; background: #fff; }
h1, h2, h3 { line-height: 1.25; }
img { max-width: 100%; height: auto; }
blockquote { margin-left: 1.5em; padding-left: 1em; border-left: 3px solid #ccc; color: #444; }
.pt-title { text-align: center; margin-bottom: 0; }
.pt-author { text-align: center; margin-top: 0.25em; color: #555; }
.pt-cover { display: block; margin: 1.5em auto; max-height: 28em; }
.pt-toc { margin: 2em 0; }
.pt-chapter { margin-top: 3em; }
`;

function tocMarkup(items: ExportTocItem[]): string {
  if (!items.length) return "";
  const entries = items.map((item) => {
    const label = escapeHtml(item.label);
    const link = item.chapter === null ? label : `<a href="#ch-${item.chapter}">${label}</a>`;
    return `<li>${link}${tocMarkup(item.children)}</li>`;
  });
  return `<ol>${entries.join("")}</ol>`;
}

function fallbackToc(book: ExportBook): ExportTocItem[] {
  return book.chapters.map((chapter, index) => ({ label: chapter.title, chapter: index, children: [] }));
}

export async function buildHtmlDocument(book: ExportBook, signal?: AbortSignal): Promise<string> {
  const urls = book.chapters.flatMap((chapter) => blobImageUrls(chapter.html));
  if (book.coverUrl) urls.push(book.coverUrl);
  const images = await fetchImages(urls, signal);
  const resolve = (src: string) => {
    if (!src.startsWith("blob:")) return src;
    const image = images.get(src);
    return image ? bytesToDataUrl(image) : null;
  };
  const cover = book.coverUrl ? images.get(book.coverUrl) : undefined;
  const toc = book.toc.length ? book.toc : fallbackToc(book);
  const chapters = book.chapters
    .map(
      (chapter, index) =>
        `<section class="pt-chapter" id="ch-${index}">\n${rewriteImageSources(chapter.html, resolve)}\n</section>`,
    )
    .join("\n");
  const css = `${DEFAULT_CSS}\n${book.css}`.replace(/<\/style/gi, "");
  return [
    "<!DOCTYPE html>",
    `<html lang="${escapeHtml(book.language || "en")}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(book.title)}</title>`,
    `<style>${css}</style>`,
    "</head>",
    "<body>",
    `<h1 class="pt-title">${escapeHtml(book.title)}</h1>`,
    book.author ? `<p class="pt-author">${escapeHtml(book.author)}</p>` : "",
    cover ? `<img class="pt-cover" alt="" src="${bytesToDataUrl(cover)}">` : "",
    `<nav class="pt-toc">${tocMarkup(toc)}</nav>`,
    chapters,
    "</body>",
    "</html>",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}
