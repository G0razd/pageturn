import { describe, expect, it } from "vitest";
import {
  PageMap,
  columnAt,
  columnCount,
  fitScale,
  isPhoneStage,
  isSpread,
  pageGeometry,
  phoneMargins,
  pdfPageSize,
  pdfScrollWidth,
  relayoutNeeded,
  scrollColumnWidth,
  stageInset,
  trackLocation,
} from "../src/reader/layout.ts";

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

describe("pageGeometry options", () => {
  it("takes the side and top margins from the options", () => {
    const geometry = pageGeometry(1600, 900, { marginX: 10, marginY: 20 });
    expect([geometry.padX, geometry.padTop, geometry.padBottom]).toEqual([10, 20, 20]);
    expect([geometry.contentWidth, geometry.contentHeight, geometry.gap]).toEqual([610, 860, 20]);
  });

  it("limits the page width", () => {
    const geometry = pageGeometry(1600, 900, { pageWidth: 500 });
    expect([geometry.pageWidth, geometry.pageHeight]).toEqual([500, 900]);
  });

  it("fills the screen at the fill width and drops the height cap", () => {
    const geometry = pageGeometry(1000, 1600, { pageWidth: 1200, spreadMode: "single" });
    expect([geometry.pageWidth, geometry.pageHeight, geometry.spread]).toEqual([1000, 1600, false]);
  });

  it("fills half the screen per page in a filled spread", () => {
    const geometry = pageGeometry(1600, 900, { pageWidth: 1200 });
    expect([geometry.pageWidth, geometry.pageHeight, geometry.spread]).toEqual([800, 900, true]);
  });

  it("keeps the height cap below the fill width", () => {
    expect(pageGeometry(1000, 1600, { pageWidth: 760, spreadMode: "single" }).pageHeight).toBe(1100);
  });

  it("forces one page on a wide screen", () => {
    const geometry = pageGeometry(1600, 900, { spreadMode: "single" });
    expect([geometry.spread, geometry.pageWidth]).toEqual([false, 630]);
  });

  it("forces two pages on a tall screen", () => {
    const geometry = pageGeometry(820, 1100, { spreadMode: "double" });
    expect([geometry.spread, geometry.pageWidth, geometry.pageHeight]).toEqual([true, 410, 1100]);
  });
});

describe("isSpread", () => {
  it("never spreads on a phone", () => {
    expect(isSpread(390, 700, "double")).toBe(false);
  });

  it("needs room for two pages when forced", () => {
    expect(isSpread(639, 900, "double")).toBe(false);
    expect(isSpread(640, 900, "double")).toBe(true);
  });

  it("follows the aspect ratio in auto", () => {
    expect(isSpread(1600, 900)).toBe(true);
    expect(isSpread(1000, 900)).toBe(false);
  });
});

describe("scroll widths", () => {
  it("maps the column width to a CSS max width", () => {
    expect(scrollColumnWidth(40)).toBe("40rem");
    expect(scrollColumnWidth(70)).toBe("none");
  });

  it("maps the column width to a PDF page width", () => {
    expect(pdfScrollWidth(2000, 40)).toBe(920);
    expect(pdfScrollWidth(500, 40)).toBe(500);
    expect(pdfScrollWidth(2000, 70)).toBe(2000);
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

  it("limits the page width and honours the spread mode", () => {
    expect(pdfPageSize(1600, 900, 0.7, { pageWidth: 400, spreadMode: "single" })).toEqual({
      pageWidth: 400,
      pageHeight: 571,
      spread: false,
    });
  });
});

describe("phone layout", () => {
  it("treats a narrow or short stage as a phone", () => {
    expect(isPhoneStage(390, 734)).toBe(true);
    expect(isPhoneStage(844, 300)).toBe(true);
    expect(isPhoneStage(1280, 700)).toBe(false);
  });

  it("caps the saved margins on a phone without touching them on a desktop", () => {
    const saved = { marginX: 80, marginY: 96, pageWidth: 760 };
    expect(phoneMargins(saved, 390, 734)).toEqual({ marginX: 18, marginY: 32, pageWidth: 760 });
    expect(phoneMargins(saved, 360, 630).marginX).toBe(16);
    expect(phoneMargins(saved, 250, 630).marginX).toBe(12);
    expect(phoneMargins(saved, 844, 300).marginX).toBe(20);
    expect(phoneMargins(saved, 1280, 700)).toBe(saved);
  });

  it("keeps smaller saved margins on a phone", () => {
    expect(phoneMargins({ marginX: 8, marginY: 12 }, 390, 734)).toEqual({ marginX: 8, marginY: 12 });
  });

  it("drops the stage inset on a narrow phone and shrinks it on a short one", () => {
    expect(stageInset(390, 734)).toBe(0);
    expect(stageInset(844, 300)).toBe(6);
    expect(stageInset(1280, 700)).toBe(24);
  });

  it("uses a single full-width page in a phone's portrait", () => {
    const geometry = pageGeometry(390, 734, phoneMargins({ marginX: 28, marginY: 48 }, 390, 734));
    expect(geometry.spread).toBe(false);
    expect(geometry.pageWidth).toBe(390);
    expect(geometry.contentWidth).toBe(354);
  });

  it("fills a phone's landscape with a two-page spread", () => {
    const geometry = pageGeometry(832, 294, { pageWidth: 760 });
    expect(geometry.spread).toBe(true);
    expect(geometry.pageWidth).toBe(416);
    expect(geometry.pageHeight).toBe(294);
  });

  it("keeps one page in a short landscape when single pages are chosen", () => {
    const geometry = pageGeometry(832, 294, { pageWidth: 600, spreadMode: "single" });
    expect(geometry.spread).toBe(false);
    expect(geometry.pageWidth).toBe(600);
  });

  it("does not spread a short stage too narrow for two pages", () => {
    expect(isSpread(620, 300)).toBe(false);
  });
});

describe("relayoutNeeded", () => {
  const laidOut = { width: 390, height: 734 };

  it("ignores the address bar sliding in and out", () => {
    expect(relayoutNeeded(laidOut, { width: 390, height: 670 })).toBe(false);
    expect(relayoutNeeded(laidOut, { width: 390, height: 614 })).toBe(false);
  });

  it("lays out again for a real resize or a rotation", () => {
    expect(relayoutNeeded(laidOut, { width: 390, height: 613 })).toBe(true);
    expect(relayoutNeeded(laidOut, { width: 391, height: 734 })).toBe(true);
    expect(relayoutNeeded(laidOut, { width: 844, height: 300 })).toBe(true);
  });
});

describe("fitScale", () => {
  it("shrinks the laid-out book into a shorter stage", () => {
    expect(fitScale({ width: 400, height: 800 }, { width: 400, height: 700 })).toBe(0.875);
    expect(fitScale({ width: 400, height: 800 }, { width: 300, height: 800 })).toBe(0.75);
  });

  it("never enlarges it", () => {
    expect(fitScale({ width: 400, height: 700 }, { width: 400, height: 800 })).toBe(1);
  });
});

describe("trackLocation", () => {
  const map = new PageMap([4, 2], 1);

  it("keeps the reading anchor while it is on the shown page", () => {
    const anchor = { unit: 0, progress: 0.3 };
    expect(trackLocation(map, anchor, 2)).toBe(anchor);
  });

  it("moves the anchor to the start of a page the reader turned to", () => {
    expect(trackLocation(map, { unit: 0, progress: 0.3 }, 3)).toEqual({ unit: 0, progress: 0.5 });
  });
});
