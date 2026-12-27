import { escapeHtml } from "./escape.ts";
import type { ExportBook } from "./model.ts";
import { bookHead, documentHead, printBodyCss, printSections, type PrintSection } from "./printDocument.ts";
import { pageGeometry, type PageGeometry, type PrintSetup } from "./printOptions.ts";

const PX_PER_MM = 96 / 25.4;
const PAD_MM = 4;
const GAP_MM = 6;
const MIN_PREVIEW_TEXT = 400;
const PREVIEW_PAGES = 3;

export function previewSize(geometry: PageGeometry, pages = PREVIEW_PAGES) {
  const width = pages * geometry.width + (pages - 1) * GAP_MM + 2 * PAD_MM;
  const height = geometry.height + 2 * PAD_MM;
  return { width: Math.ceil(width * PX_PER_MM), height: Math.ceil(height * PX_PER_MM) };
}

const textLength = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim().length;

export function previewSectionIndex(sections: PrintSection[]): number {
  const index = sections.findIndex((section) => textLength(section.html) >= MIN_PREVIEW_TEXT);
  return index === -1 ? 0 : index;
}

const mm = (value: number) => `${+value.toFixed(2)}mm`;

function previewCss(setup: PrintSetup, geometry: PageGeometry): string {
  const { width, height, top, inner, outer, bottom } = geometry;
  const font = setup.typography.font === "inherit" ? "Georgia, serif" : setup.typography.font;
  return `
html, body { background: transparent !important; }
.pv { display: flex; gap: ${GAP_MM}mm; padding: ${PAD_MM}mm; }
.pv-page { position: relative; flex: none; width: ${mm(width)}; height: ${mm(height)}; background: #fff; color: #000; overflow: hidden; box-shadow: 0 0.5mm 3mm rgba(0, 0, 0, 0.3); }
.pv-area, .pv-head, .pv-foot { left: ${mm(inner)}; right: ${mm(outer)}; }
.pv-left .pv-area, .pv-left .pv-head, .pv-left .pv-foot { left: ${mm(outer)}; right: ${mm(inner)}; }
.pv-area { position: absolute; top: ${mm(top)}; bottom: ${mm(bottom)}; overflow: hidden; }
.pv-shift { margin-top: ${mm(-(height - top - bottom))}; }
.pv-head, .pv-foot { position: absolute; box-sizing: border-box; font: italic 8.5pt/1.2 ${font}; color: #555; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pv-head { top: 0; height: ${mm(top)}; padding-bottom: 4mm; display: flex; align-items: flex-end; }
.pv-head.right { justify-content: flex-end; }
.pv-foot { bottom: 0; height: ${mm(bottom)}; padding-top: 4mm; text-align: center; font-style: normal; }
.pv-cover { display: flex; align-items: center; justify-content: center; height: 100%; }
.pv-cover img { display: block; width: 100%; height: 100%; object-fit: contain; }
.pv .pt-print-section { break-before: auto; }
`;
}

const picturePage = (url: string) =>
  `<div class="pv-page"><div class="pv-cover"><img alt="" src="${escapeHtml(url)}"></div></div>`;

function textPages(book: ExportBook, setup: PrintSetup): string[] {
  const sections = printSections(book);
  const index = previewSectionIndex(sections);
  const section = sections[index];
  const titlePage = `<div class="pv-page"><div class="pv-area"><div class="pt-print-titlepage"><h1>${escapeHtml(book.title)}</h1>${book.author ? `<p>${escapeHtml(book.author)}</p>` : ""}</div></div></div>`;
  const front = book.coverUrl ? picturePage(book.coverUrl) : titlePage;
  if (!section) return [front];
  const firstNumber = (book.coverUrl ? 2 : 1) + (setup.options.toc ? 1 : 0) + index + 1;
  const title = bookHead(book.title);
  return [
    front,
    contentPage(setup, title, section, firstNumber, false),
    contentPage(setup, title, section, firstNumber + 1, true),
  ];
}

function contentPage(
  setup: PrintSetup,
  title: string,
  section: PrintSection,
  number: number,
  shifted: boolean,
): string {
  const left = number % 2 === 0;
  const headText = left ? title : section.head;
  const head = setup.options.header
    ? `<div class="pv-head${left ? "" : " right"}">${escapeHtml(headText)}</div>`
    : "";
  const foot = setup.options.footer ? `<div class="pv-foot">${number}</div>` : "";
  const body = `<div class="book-content${shifted ? " pv-shift" : ""}"><section class="pt-print-section">${section.html}</section></div>`;
  return `<div class="pv-page${left ? " pv-left" : ""}">${head}<div class="pv-area">${body}</div>${foot}</div>`;
}

export function buildPreviewDocument(book: ExportBook, setup: PrintSetup): string {
  const geometry = pageGeometry(setup.options);
  const pages = book.pageImages?.slice(0, PREVIEW_PAGES).map(picturePage) ?? textPages(book, setup);
  const css = [printBodyCss(setup, geometry, book.language), book.css, previewCss(setup, geometry)].join(
    "\n",
  );
  return [documentHead(book, css), '<body><div class="pv">', ...pages, "</div></body>", "</html>", ""].join(
    "\n",
  );
}
