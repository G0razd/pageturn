import type { PagedBook } from "../book/types.ts";
import { fitPage, type Box } from "./pageFit.ts";
import { renderBookPage, type PageRendering } from "./pageRender.ts";
import { createPageSheet } from "./pageSheet.ts";

export function renderPageInBox(
  book: PagedBook,
  index: number,
  host: HTMLElement,
  box: Box,
  light: boolean,
  onError: (failure: unknown) => void = console.error,
): PageRendering {
  const { backing, sheet, canvas, textLayer } = createPageSheet(index);
  host.replaceChildren(backing);
  let cancelled = false;
  let rendering: PageRendering | null = null;
  const draw = async () => {
    const { width, height, left, top } = fitPage(await book.pageAspect(index), box);
    if (cancelled) return;
    if (width !== box.width || height !== box.height)
      Object.assign(sheet.style, {
        width: `${width}px`,
        height: `${height}px`,
        left: `${left}px`,
        top: `${top}px`,
      });
    rendering = renderBookPage(book, index, canvas, width, light, textLayer);
    await rendering.done;
  };
  return {
    done: draw().catch((failure: unknown) => {
      if (!cancelled) onError(failure);
    }),
    cancel() {
      cancelled = true;
      rendering?.cancel();
    },
  };
}
