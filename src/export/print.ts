import type { PagedBook } from "../book/types.ts";
import { t } from "../i18n/translate.ts";
import { appShell } from "../shell.ts";
import type { ExportBook } from "./model.ts";
import { buildPagesDocument, buildPrintDocument } from "./printDocument.ts";
import type { PrintSetup } from "./printOptions.ts";
import type { ProgressOptions } from "./text.ts";

const PRINT_FRAME_CLASS = "pt-print-frame";

const RENDER_WIDTH = 794;
const RENDER_PIXEL_RATIO = 1.5;
const FONT_WAIT_MS = 3000;

interface ActivePrint {
  frame: HTMLIFrameElement;
  url: string;
  callbacks: (() => void)[];
}

let active: ActivePrint | null = null;

function finish() {
  const current = active;
  if (!current) return;
  active = null;
  current.frame.remove();
  URL.revokeObjectURL(current.url);
  current.callbacks.forEach((callback) => callback());
}

export function afterPrint(callback: () => void) {
  if (active) active.callbacks.push(callback);
  else callback();
}

const timeout = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function settle(frameDocument: Document) {
  const images = Array.from(frameDocument.images).map((image) => image.decode().catch(() => undefined));
  await Promise.race([Promise.all([...images, frameDocument.fonts?.ready]), timeout(FONT_WAIT_MS)]);
}

export function createPrintFrame(): HTMLIFrameElement {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  frame.className = PRINT_FRAME_CLASS;
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText =
    "position: fixed; right: 0; bottom: 0; width: 1px; height: 1px; border: 0; opacity: 0; pointer-events: none;";
  return frame;
}

async function printHtml(html: string, title: string, signal?: AbortSignal) {
  const printNatively = appShell()?.printHtml;
  if (printNatively) return printNatively(html, title);
  finish();
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const frame = createPrintFrame();
  const current: ActivePrint = { frame, url, callbacks: [] };
  active = current;
  const loaded = new Promise<void>((resolve) =>
    frame.addEventListener("load", () => resolve(), { once: true }),
  );
  frame.src = url;
  document.body.append(frame);
  try {
    await loaded;
    const view = frame.contentWindow;
    if (!view) throw new Error("The print frame did not load");
    await settle(view.document);
    signal?.throwIfAborted();
    view.addEventListener("afterprint", finish, { once: true });
    window.addEventListener("afterprint", finish, { once: true });
    view.focus();
    view.print();
  } catch (error) {
    if (active === current) finish();
    throw error;
  }
}

export async function printBook(book: ExportBook, setup: PrintSetup, signal?: AbortSignal) {
  await printHtml(
    buildPrintDocument(book, setup, { contents: t("export.printContents") }),
    book.title,
    signal,
  );
}

export async function printRenderedPages(
  book: PagedBook,
  setup: PrintSetup,
  { onProgress, signal }: ProgressOptions = {},
) {
  const images: string[] = [];
  for (let index = 0; index < book.pageCount; index++) {
    signal?.throwIfAborted();
    const canvas = document.createElement("canvas");
    await book.renderPage(index, canvas, RENDER_WIDTH, RENDER_PIXEL_RATIO, signal);
    images.push(canvas.toDataURL("image/jpeg", 0.85));
    onProgress?.(index + 1, book.pageCount);
  }
  signal?.throwIfAborted();
  await printHtml(buildPagesDocument(book.title, images, setup.options), book.title, signal);
}
