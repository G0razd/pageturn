import type { PagedBook } from "../book/types.ts";
import { pdfPixelRatio } from "../perf/policy.ts";

export interface PageRendering {
  cancel(): void;
  done: Promise<void>;
}

export function renderBookPage(
  book: PagedBook,
  index: number,
  canvas: HTMLCanvasElement,
  cssWidth: number,
  light = false,
  textLayer?: HTMLElement,
): PageRendering {
  const controller = new AbortController();
  const pixels = book.renderPage(
    index,
    canvas,
    cssWidth,
    pdfPixelRatio(window.devicePixelRatio, light),
    controller.signal,
  );
  const text =
    textLayer && book.renderTextLayer
      ? book.renderTextLayer(index, textLayer, cssWidth, controller.signal)
      : Promise.resolve();
  return {
    done: Promise.all([pixels, text]).then(() => undefined),
    cancel() {
      controller.abort();
      canvas.width = 0;
      canvas.height = 0;
      textLayer?.replaceChildren();
    },
  };
}
