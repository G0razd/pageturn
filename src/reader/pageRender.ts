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
): PageRendering {
  const controller = new AbortController();
  const done = book.renderPage(
    index,
    canvas,
    cssWidth,
    pdfPixelRatio(window.devicePixelRatio, light),
    controller.signal,
  );
  return {
    done,
    cancel() {
      controller.abort();
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
