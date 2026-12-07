import type { PagedBook } from "../book/types.ts";
import { escapeHtml } from "./escape.ts";
import type { ExportBook } from "./model.ts";
import type { ProgressOptions } from "./text.ts";

export const PRINT_ROOT_CLASS = "pt-print-root";

const RENDER_WIDTH = 794;
const RENDER_PIXEL_RATIO = 1.5;

const PRINT_STYLES = `
@media screen { .${PRINT_ROOT_CLASS} { display: none; } }
@media print {
  body > *:not(.${PRINT_ROOT_CLASS}) { display: none !important; }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  .${PRINT_ROOT_CLASS} { display: block; color: #000; background: #fff; font: 11pt/1.55 Georgia, "Times New Roman", serif; }
  .${PRINT_ROOT_CLASS} h1, .${PRINT_ROOT_CLASS} h2, .${PRINT_ROOT_CLASS} h3 { break-after: avoid; line-height: 1.25; }
  .${PRINT_ROOT_CLASS} p { orphans: 3; widows: 3; }
  .${PRINT_ROOT_CLASS} img { max-width: 100%; height: auto; break-inside: avoid; }
  .${PRINT_ROOT_CLASS} .pt-print-title { text-align: center; margin-top: 30vh; }
  .${PRINT_ROOT_CLASS} .pt-print-author { text-align: center; }
  .${PRINT_ROOT_CLASS} .pt-print-chapter { break-before: page; }
  .${PRINT_ROOT_CLASS} .pt-print-page { break-after: page; text-align: center; }
  .${PRINT_ROOT_CLASS} .pt-print-page img { width: 100%; }
}
`;

function printMarkup(book: ExportBook): string {
  const chapters = book.chapters.map(
    (chapter) => `<section class="pt-print-chapter">${chapter.html}</section>`,
  );
  return [
    `<h1 class="pt-print-title">${escapeHtml(book.title)}</h1>`,
    book.author ? `<p class="pt-print-author">${escapeHtml(book.author)}</p>` : "",
    ...chapters,
  ].join("\n");
}

function mountAndPrint(root: HTMLElement) {
  root.classList.add(PRINT_ROOT_CLASS);
  const style = document.createElement("style");
  style.textContent = PRINT_STYLES;
  const cleanup = () => {
    window.removeEventListener("afterprint", cleanup);
    root.remove();
    style.remove();
  };
  window.addEventListener("afterprint", cleanup);
  document.head.append(style);
  document.body.append(root);
  window.print();
}

export function printBook(book: ExportBook) {
  const root = document.createElement("div");
  root.innerHTML = printMarkup(book);
  mountAndPrint(root);
}

export async function printRenderedPages(book: PagedBook, { onProgress, signal }: ProgressOptions = {}) {
  const root = document.createElement("div");
  for (let index = 0; index < book.pageCount; index++) {
    signal?.throwIfAborted();
    const canvas = document.createElement("canvas");
    await book.renderPage(index, canvas, RENDER_WIDTH, RENDER_PIXEL_RATIO, signal);
    const image = document.createElement("img");
    image.alt = "";
    image.src = canvas.toDataURL("image/jpeg", 0.85);
    const page = document.createElement("section");
    page.className = "pt-print-page";
    page.append(image);
    root.append(page);
    onProgress?.(index + 1, book.pageCount);
  }
  signal?.throwIfAborted();
  mountAndPrint(root);
}
