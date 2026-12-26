import { describe, expect, it } from "vitest";
import {
  PageMap,
  charsPerLine,
  columnAt,
  columnCount,
  continuationOffset,
  fitScale,
  hasRunningHeads,
  isPhoneStage,
  isSpread,
  marginLimits,
  pageGeometry,
  pdfPageSize,
  pdfScrollWidth,
  relayoutNeeded,
  scrollColumnWidth,
  stageInset,
  trackLocation,
} from "../src/reader/layout.ts";
import { anchorPage, spreadOfPage } from "../src/reader/spreads.ts";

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
    expect(isPhoneStage(1318, 442)).toBe(false);
  });

  it("limits the margins to what leaves a readable page", () => {
    expect(marginLimits(390, 700, 16)).toEqual({ marginX: 82, marginY: 140 });
    expect(marginLimits(300, 280, 32)).toEqual({ marginX: 36, marginY: 56 });
  });

  it("holds the margins inside the limits", () => {
    const { padX, padTop, contentWidth } = pageGeometry(360, 300, { marginX: 80, marginY: 96, fontSize: 16 });
    expect([padX, padTop, contentWidth]).toEqual([68, 60, 224]);
  });

  it("drops the running heads when the top margin has no room for them", () => {
    expect(hasRunningHeads({ padTop: 31 })).toBe(true);
    expect(hasRunningHeads({ padTop: 20 })).toBe(false);
  });

  it("drops the stage inset on a narrow phone and shrinks it on a short one", () => {
    expect(stageInset(390, 734)).toBe(0);
    expect(stageInset(844, 300)).toBe(6);
    expect(stageInset(1280, 700)).toBe(24);
    expect(stageInset(1366, 490)).toBe(24);
  });

  it("gives way before the desk turns a window into a phone", () => {
    expect(stageInset(900, 479)).toBe(6);
    expect(stageInset(900, 480)).toBe(0);
    expect(stageInset(900, 510)).toBe(15);
    expect(stageInset(640, 800)).toBe(20);
    expect(stageInset(970, 470)).toBe(4);
  });

  it("keeps the desktop page in a low laptop window", () => {
    const { pageWidth, spread } = pageGeometry(1318, 442, { marginX: 28, marginY: 48, pageWidth: 760 });
    expect([pageWidth, spread]).toEqual([420, true]);
  });

  it("uses a single full-width page in a phone's portrait", () => {
    const geometry = pageGeometry(390, 734, { marginX: 22, marginY: 40 });
    expect(geometry.spread).toBe(false);
    expect(geometry.pageWidth).toBe(390);
    expect(geometry.contentWidth).toBe(346);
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

describe("pages at middle widths", () => {
  const saved = { marginX: 28, marginY: 48, pageWidth: 760, fontSize: 16.96 };

  it("shows one whole page on a 683 x 750 window", () => {
    const geometry = pageGeometry(635, 592, saved);
    expect([geometry.spread, geometry.pageWidth, geometry.pageHeight]).toEqual([false, 420, 592]);
    expect([geometry.padX, geometry.padTop, geometry.padBottom]).toEqual([28, 48, 48]);
  });

  it("keeps a page readable on a low window", () => {
    expect(pageGeometry(800, 500, saved).pageWidth).toBe(420);
    expect(pageGeometry(800, 500, { ...saved, pageWidth: 360 }).pageWidth).toBe(360);
  });

  it("opens two chosen pages only when both hold a readable line", () => {
    expect(pageGeometry(660, 700, { ...saved, spreadMode: "double" }).spread).toBe(true);
    const large = pageGeometry(660, 700, { ...saved, spreadMode: "double", fontSize: 33.92 });
    expect([large.spread, large.pageWidth]).toEqual([false, 489]);
  });

  it("never makes a spread wider than the stage", () => {
    for (let width = 560; width <= 900; width += 20) {
      for (const spreadMode of ["auto", "single", "double"] as const) {
        const geometry = pageGeometry(width, 640, { ...saved, spreadMode });
        expect(geometry.pageWidth * (geometry.spread ? 2 : 1)).toBeLessThanOrEqual(width);
        expect(charsPerLine(geometry.contentWidth, 16.96)).toBeGreaterThanOrEqual(28);
      }
    }
  });
});

describe("continued units", () => {
  const map = new PageMap([3, 2, 1, 2], 1, [false, true, true, false]);

  it("starts a continued unit on the last page of the unit before it", () => {
    expect(map.starts).toEqual([1, 3, 4, 5]);
    expect(map.total).toBe(7);
  });

  it("lists every unit that shares a page", () => {
    expect(map.refs(2)).toEqual([{ unit: 0, page: 1 }]);
    expect(map.refs(3)).toEqual([
      { unit: 0, page: 2 },
      { unit: 1, page: 0 },
    ]);
    expect(map.refs(4)).toEqual([
      { unit: 1, page: 1 },
      { unit: 2, page: 0 },
    ]);
    expect(map.refs(5)).toEqual([{ unit: 3, page: 0 }]);
    expect(map.refs(0)).toEqual([]);
  });

  it("finds a shared page from both units", () => {
    expect(map.indexOf({ unit: 0, progress: 0.7 })).toBe(3);
    expect(map.indexOf({ unit: 1, progress: 0 })).toBe(3);
  });

  it("gives a blank unit no page and opens it on the next one with content", () => {
    const gaps = new PageMap([2, 0, 3, 0], 1);
    expect(gaps.starts).toEqual([1, 3, 3, 6]);
    expect(gaps.total).toBe(6);
    expect(gaps.index(1, 0)).toBe(3);
    expect(gaps.indexOf({ unit: 1, progress: 0.5 })).toBe(3);
    expect(gaps.index(3, 0)).toBe(5);
    expect(gaps.location(3)).toEqual({ unit: 2, progress: 0 });
    expect(gaps.refs(3)).toEqual([{ unit: 2, page: 0 }]);
  });

  it("shares a page across a blank unit in the middle of a cut chapter", () => {
    const gaps = new PageMap([2, 0, 2], 1, [false, true, true]);
    expect(gaps.starts).toEqual([1, 2, 2]);
    expect(gaps.total).toBe(4);
    expect(gaps.refs(2)).toEqual([
      { unit: 0, page: 1 },
      { unit: 2, page: 0 },
    ]);
  });

  it("ends a cut chapter on its last page with content when the final part is blank", () => {
    const gaps = new PageMap([2, 0], 1, [false, true]);
    expect(gaps.total).toBe(3);
    expect(gaps.location(2)).toEqual({ unit: 0, progress: 0.5 });
  });

  it("puts the next block one collapsed margin below the last one", () => {
    expect(continuationOffset(200, 12, 0, 600)).toBe(212);
    expect(continuationOffset(200, 12, 20, 600)).toBe(200);
    expect(continuationOffset(200, 12, 5, 600)).toBe(207);
  });

  it("skips no more than the rest of the page after a block that is taller than the page", () => {
    expect(continuationOffset(62000, 12, 0, 600)).toBe(600);
  });
});

describe("relayoutNeeded", () => {
  const laidOut = { width: 390, height: 734, viewportHeight: 844 };
  const resized = (change: number) => ({ width: 390, height: 734 + change, viewportHeight: 844 + change });

  it("ignores the address bar sliding in and out on a touch screen", () => {
    expect(relayoutNeeded(laidOut, resized(-64), true)).toBe(false);
    expect(relayoutNeeded(laidOut, resized(56), true)).toBe(false);
  });

  it("follows every height change with a mouse", () => {
    expect(relayoutNeeded(laidOut, resized(-64), false)).toBe(true);
    expect(relayoutNeeded(laidOut, laidOut, false)).toBe(false);
  });

  it("lays out again when focus mode hides the bars", () => {
    expect(relayoutNeeded(laidOut, { width: 390, height: 844, viewportHeight: 844 }, true)).toBe(true);
  });

  it("lays out again for a real resize or a rotation", () => {
    expect(relayoutNeeded(laidOut, resized(-121), true)).toBe(true);
    expect(relayoutNeeded(laidOut, { width: 391, height: 734, viewportHeight: 844 }, true)).toBe(true);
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
    expect(trackLocation(map, anchor, 2, false)).toBe(anchor);
  });

  it("moves the anchor to the start of a page the reader turned to", () => {
    expect(trackLocation(map, { unit: 0, progress: 0.3 }, 3, false)).toEqual({ unit: 0, progress: 0.5 });
  });

  it("keeps an anchor on the right page when the spread reports its left page", () => {
    const anchor = { unit: 0, progress: 0.3 };
    expect(trackLocation(map, anchor, 1, true)).toBe(anchor);
  });

  it("moves the anchor to the left page of a spread the reader turned to", () => {
    expect(trackLocation(map, { unit: 0, progress: 0.3 }, 3, true)).toEqual({ unit: 0, progress: 0.5 });
    expect(trackLocation(map, { unit: 0, progress: 0.8 }, 1, true)).toEqual({ unit: 0, progress: 0 });
  });

  it("does not take the page after a single page for the shown one", () => {
    expect(trackLocation(map, { unit: 0, progress: 0.3 }, 1, false)).toEqual({ unit: 0, progress: 0 });
  });

  it("saves the chapter a jump went to when it starts on the right page", () => {
    const chapters = new PageMap([3, 4], 1);
    const jump = chapters.locationIn(1, chapters.index(1, 0));
    expect(chapters.indexOf(jump)).toBe(4);
    expect(trackLocation(chapters, jump, 3, true)).toEqual({ unit: 1, progress: 0 });
  });

  it("ends at the same place after five larger and five smaller text sizes", () => {
    const pagesPerSize = [10, 11, 13, 15, 17, 19, 17, 15, 13, 11, 10];
    const shown: number[] = [];
    let place = { unit: 1, progress: 0.5 };
    for (const pages of pagesPerSize) {
      const layout = new PageMap([pages, pages], 1);
      const left = anchorPage(spreadOfPage(layout.indexOf(place), true), layout.total + 1, true);
      place = trackLocation(layout, place, left, true);
      shown.push(left);
    }
    expect(place).toEqual({ unit: 1, progress: 0.5 });
    expect(shown).toEqual([15, 17, 19, 23, 25, 29, 25, 23, 19, 17, 15]);
  });
});

describe("PageMap.locationIn", () => {
  it("gives the place of a page inside its chapter", () => {
    const map = new PageMap([5, 4], 1);
    expect(map.locationIn(1, 6)).toEqual({ unit: 1, progress: 0 });
    expect(map.locationIn(1, 7)).toEqual({ unit: 1, progress: 0.25 });
  });

  it("names the wanted chapter on a page that two chapters share", () => {
    const map = new PageMap([4, 2], 1, [false, true]);
    expect(map.location(4)).toEqual({ unit: 1, progress: 0 });
    expect(map.locationIn(0, 4)).toEqual({ unit: 0, progress: 0.75 });
  });

  it("takes the chapter on the page when the wanted one has no pages", () => {
    expect(new PageMap([2, 0, 2], 1).locationIn(1, 3)).toEqual({ unit: 2, progress: 0 });
  });
});
