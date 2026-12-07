import { describe, expect, it } from "vitest";
import { PageMap, columnAt, columnCount, pageGeometry, pdfPageSize } from "../src/reader/layout.ts";

describe("pageGeometry", () => {
  it("fills a phone screen with one page", () => {
    const geometry = pageGeometry(390, 700);
    expect([geometry.spread, geometry.pageWidth, geometry.pageHeight]).toEqual([false, 390, 700]);
    expect(geometry.contentWidth).toBe(346);
  });

  it("opens a spread on a wide screen", () => {
    const geometry = pageGeometry(1600, 900);
    expect([geometry.spread, geometry.pageWidth, geometry.pageHeight]).toEqual([true, 630, 900]);
  });

  it("shows one page on a tall tablet", () => {
    expect(pageGeometry(820, 1100).spread).toBe(false);
  });
});

describe("columns", () => {
  it("counts columns from the scroll width", () => {
    expect(columnCount(300, 300, 40)).toBe(1);
    expect(columnCount(300 * 3 + 40 * 2, 300, 40)).toBe(3);
  });

  it("finds the column of an offset", () => {
    expect(columnAt(0, 300, 40)).toBe(0);
    expect(columnAt(300, 300, 40)).toBe(0);
    expect(columnAt(339, 300, 40)).toBe(1);
    expect(columnAt(341, 300, 40)).toBe(1);
    expect(columnAt(700, 300, 40)).toBe(2);
  });
});

describe("PageMap", () => {
  const map = new PageMap([3, 1, 4], 1);

  it("numbers pages after the leading cover", () => {
    expect(map.starts).toEqual([1, 4, 5]);
    expect(map.total).toBe(9);
  });

  it("maps a page index to its chapter page", () => {
    expect(map.ref(0)).toBeNull();
    expect(map.ref(1)).toEqual({ unit: 0, page: 0 });
    expect(map.ref(4)).toEqual({ unit: 1, page: 0 });
    expect(map.ref(8)).toEqual({ unit: 2, page: 3 });
    expect(map.ref(9)).toBeNull();
  });

  it("clamps a chapter page into the chapter", () => {
    expect(map.index(2, 10)).toBe(8);
    expect(map.index(0, -1)).toBe(1);
  });

  it("round-trips a location", () => {
    expect(map.location(7)).toEqual({ unit: 2, progress: 0.5 });
    expect(map.indexOf({ unit: 2, progress: 0.5 })).toBe(7);
    expect(map.indexOf({ unit: 0, progress: 2 / 3 })).toBe(3);
  });
});

describe("pdfPageSize", () => {
  it("fits two A4 pages side by side on a wide screen", () => {
    expect(pdfPageSize(1600, 900, 0.7)).toEqual({ pageWidth: 630, pageHeight: 900, spread: true });
  });

  it("fits one page by width on a phone", () => {
    expect(pdfPageSize(390, 800, 0.7)).toEqual({ pageWidth: 390, pageHeight: 557, spread: false });
  });
});
