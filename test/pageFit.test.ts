// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import type { PagedBook } from "../src/book/types.ts";
import { fitPage } from "../src/reader/pageFit.ts";
import { renderPageInBox } from "../src/reader/pageInBox.ts";

const BOX = { width: 431, height: 610 };

describe("fitPage", () => {
  it("fits a landscape page by width and centres it in an upright box", () => {
    expect(fitPage(842 / 595, BOX)).toEqual({ width: 431, height: 305, left: 0, top: 153 });
  });

  it("fits an upright page by height and centres it in a landscape box", () => {
    expect(fitPage(0.5, { width: 800, height: 600 })).toEqual({ width: 300, height: 600, left: 250, top: 0 });
  });

  it("fills the box when only rounding sets the shapes apart", () => {
    expect(fitPage(0.704, BOX)).toEqual({ width: 431, height: 610, left: 0, top: 0 });
    expect(fitPage(0.7, BOX)).toEqual({ width: 427, height: 610, left: 2, top: 0 });
  });

  it("fills the box when the page has no usable shape", () => {
    for (const aspect of [0, NaN, Infinity])
      expect(fitPage(aspect, BOX)).toEqual({ width: 431, height: 610, left: 0, top: 0 });
  });
});

describe("renderPageInBox", () => {
  const paged = (aspect: number) => {
    const renderPage = vi.fn(async (..._: unknown[]) => undefined);
    const renderTextLayer = vi.fn(async (..._: unknown[]) => undefined);
    const book = { pageAspect: async () => aspect, renderPage, renderTextLayer } as unknown as PagedBook;
    return { book, renderPage, renderTextLayer };
  };

  it("draws the picture and its text at the width of the fitted page", async () => {
    const { book, renderPage, renderTextLayer } = paged(0.5);
    const host = document.createElement("div");
    await renderPageInBox(book, 3, host, { width: 800, height: 600 }, false).done;
    const sheet = host.querySelector<HTMLElement>(".pt-pdf-sheet")!;
    expect(sheet.style.cssText).toBe("width: 300px; height: 600px; left: 250px; top: 0px;");
    expect([renderPage.mock.calls[0]![0], renderPage.mock.calls[0]![2]]).toEqual([3, 300]);
    expect([renderTextLayer.mock.calls[0]![0], renderTextLayer.mock.calls[0]![2]]).toEqual([3, 300]);
  });

  it("leaves a page that fills its box to the stylesheet", async () => {
    const host = document.createElement("div");
    await renderPageInBox(paged(595 / 842).book, 0, host, BOX, false).done;
    expect(host.querySelector<HTMLElement>(".pt-pdf-sheet")!.style.cssText).toBe("");
  });

  it("draws nothing once it was cancelled before the shape was known", async () => {
    const { book, renderPage } = paged(0.5);
    const rendering = renderPageInBox(book, 0, document.createElement("div"), BOX, false);
    rendering.cancel();
    await rendering.done;
    expect(renderPage).not.toHaveBeenCalled();
  });
});
