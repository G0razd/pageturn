// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { configureAssets } from "../src/book/assets.ts";
import { openDjvu } from "../src/book/djvu.ts";
import {
  drawnSize,
  isSharpEnough,
  keptSize,
  pagesToDrop,
  sizeWithin,
  stripsOf,
} from "../src/book/pageRaster.ts";
import type { PagedBook } from "../src/book/types.ts";

const FINE = { width: 3600, height: 5400 };
const SMALL = { width: 1000, height: 1500 };

describe("page sizes", () => {
  it("leaves a size under the limit alone and shrinks a larger one in its own shape", () => {
    expect(sizeWithin({ width: 3000, height: 4000 }, 16_000_000)).toEqual({ width: 3000, height: 4000 });
    expect(sizeWithin(FINE, 16_000_000)).toEqual({ width: 3265, height: 4898 });
  });

  it("draws at the width asked for until the canvas would be too large", () => {
    expect(drawnSize(FINE, 975)).toEqual({ width: 975, height: 1463 });
    expect(drawnSize(SMALL, 2000)).toEqual({ width: 2000, height: 3000 });
    expect(drawnSize(FINE, 4680)).toEqual({ width: 3265, height: 4898 });
  });

  it("keeps a small scan whole and a fine one at the size drawn", () => {
    expect(keptSize(SMALL, drawnSize(SMALL, 300))).toEqual({ width: 1000, height: 1500 });
    expect(keptSize(FINE, drawnSize(FINE, 300))).toEqual({ width: 1632, height: 2449 });
    expect(keptSize(FINE, drawnSize(FINE, 2400))).toEqual({ width: 2400, height: 3600 });
  });

  it("asks for a sharper copy only when the scan has one", () => {
    expect(isSharpEnough({ width: 1632, height: 2449 }, FINE, drawnSize(FINE, 1200))).toBe(true);
    expect(isSharpEnough({ width: 1632, height: 2449 }, FINE, drawnSize(FINE, 2400))).toBe(false);
    expect(isSharpEnough({ width: 3265, height: 4898 }, FINE, drawnSize(FINE, 9000))).toBe(true);
    expect(isSharpEnough(SMALL, SMALL, drawnSize(SMALL, 3000))).toBe(true);
  });

  it("drops the oldest pages by their pixels, never the newest", () => {
    const pages = (count: number, width: number, height: number) =>
      Array.from({ length: count }, (_, index): [number, { width: number; height: number }] => [
        index,
        { width, height },
      ]);
    expect(pagesToDrop(pages(16, 1000, 1500))).toEqual([]);
    expect(pagesToDrop(pages(17, 1000, 1500))).toEqual([0]);
    expect(pagesToDrop(pages(4, 2500, 4000))).toEqual([1, 0]);
    expect(pagesToDrop(pages(2, 5000, 5000))).toEqual([0]);
  });

  it("covers every row once, with strips that overlap in the scan", () => {
    const strips = stripsOf({ width: 1000, height: 2500 }, { width: 400, height: 1000 });
    expect(strips).toEqual([
      { top: 0, rows: 400, sourceTop: 0, sourceRows: 1006 },
      { top: 400, rows: 400, sourceTop: 994, sourceRows: 1012 },
      { top: 800, rows: 200, sourceTop: 1994, sourceRows: 506 },
    ]);
  });
});

describe("a DjVu book", () => {
  let largest: number;
  let decoded: number[];
  let book: PagedBook;

  const open = async (pages: { width: number; height: number }[]) => {
    const task = (value: unknown) => ({ run: async () => value });
    vi.stubGlobal("DjVu", {
      Worker: class {
        createDocument = async () => {};
        terminate = () => {};
        doc = {
          getPagesQuantity: () => task(pages.length),
          getContents: () => task(null),
          getPage: (number: number) => ({
            getImageData: () => ({
              run: async () => {
                decoded.push(number - 1);
                return pages[number - 1];
              },
            }),
          }),
        };
      },
    });
    configureAssets({ djvuScript: "/djvu.js" });
    const append = vi.spyOn(document.head, "append").mockImplementation((script) => {
      queueMicrotask(() => (script as HTMLScriptElement).onload?.(new Event("load")));
    });
    book = await openDjvu({ arrayBuffer: async () => new ArrayBuffer(1) } as Blob, "scan.djvu");
    append.mockRestore();
  };

  const draw = async (index: number, width: number) => {
    const canvas = document.createElement("canvas");
    await book.renderPage(index, canvas, width, 1);
    return [canvas.width, canvas.height];
  };

  beforeEach(() => {
    largest = 0;
    decoded = [];
    const record = function (this: { canvas: HTMLCanvasElement }) {
      largest = Math.max(largest, this.canvas.width * this.canvas.height);
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      return {
        canvas: this,
        putImageData: record,
        drawImage: record,
        save() {},
        restore() {},
        beginPath() {},
        rect() {},
        clip() {},
      } as unknown as CanvasRenderingContext2D;
    } as unknown as HTMLCanvasElement["getContext"]);
  });

  afterEach(() => {
    book.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("never makes a canvas over 16 million pixels, however fine the scan or close the zoom", async () => {
    await open([FINE, { width: 5400, height: 3600 }, { width: 9000, height: 12000 }]);
    expect(await draw(0, 975)).toEqual([975, 1463]);
    expect(await draw(1, 975)).toEqual([975, 650]);
    expect(await draw(2, 6000)).toEqual([3464, 4618]);
    expect(largest).toBeGreaterThan(1_000_000);
    expect(largest).toBeLessThanOrEqual(16_000_000);
  });

  it("decodes a fine page again when the reader zooms in, and not when they zoom out", async () => {
    await open([FINE]);
    await draw(0, 975);
    await draw(0, 1500);
    expect(decoded).toEqual([0]);
    expect(await draw(0, 2400)).toEqual([2400, 3600]);
    expect(decoded).toEqual([0, 0]);
    await draw(0, 975);
    expect(decoded).toEqual([0, 0]);
  });

  it("keeps many small pages and few large ones", async () => {
    await open([...Array.from({ length: 10 }, () => SMALL), FINE, FINE, FINE]);
    for (let index = 0; index < 10; index++) await draw(index, 975);
    await draw(0, 975);
    expect(decoded).toHaveLength(10);
    for (const index of [10, 11, 12]) await draw(index, 2400);
    decoded = [];
    for (const index of [12, 11, 10]) await draw(index, 2400);
    expect(decoded).toEqual([10]);
  });
});
