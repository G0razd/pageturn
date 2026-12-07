import { describe, expect, it } from "vitest";
import { heroFrame, heroGeometry, heroGoesLive, heroLocation, heroScale } from "../src/library/hero.ts";
import { PageMap } from "../src/reader/layout.ts";

describe("heroGoesLive", () => {
  it("turns the hero live on a fast device", () => {
    expect(heroGoesLive({ cores: 8, memoryGb: 8 })).toBe(true);
    expect(heroGoesLive({})).toBe(true);
  });

  it("keeps the static cover on a slow device or with Save-Data", () => {
    expect(heroGoesLive({ cores: 4, memoryGb: 8 })).toBe(false);
    expect(heroGoesLive({ cores: 8, memoryGb: 2 })).toBe(false);
    expect(heroGoesLive({ cores: 8, memoryGb: 8, saveData: true })).toBe(false);
  });

  it("stays live under reduced motion", () => {
    expect(heroGoesLive({ cores: 8, memoryGb: 8, reducedMotion: true })).toBe(true);
  });
});

describe("heroGeometry", () => {
  it("lays out a desktop spread at full reader size", () => {
    expect(heroGeometry(true)).toEqual({
      pageWidth: 532,
      pageHeight: 760,
      spread: true,
      padX: 48,
      padTop: 52,
      padBottom: 52,
      contentWidth: 436,
      contentHeight: 656,
      gap: 96,
    });
  });

  it("lays out one full-size page for a phone", () => {
    const geometry = heroGeometry(false);
    expect(geometry.spread).toBe(false);
    expect(geometry.pageWidth).toBe(532);
    expect(geometry.pageHeight).toBe(760);
  });
});

describe("heroFrame", () => {
  it("frames the book with room for its case", () => {
    expect(heroFrame(heroGeometry(true))).toEqual({ width: 1124, height: 820 });
    expect(heroFrame(heroGeometry(false))).toEqual({ width: 592, height: 820 });
  });
});

describe("heroScale", () => {
  const frame = { width: 1124, height: 820 };

  it("shrinks the book to fit the stage", () => {
    expect(heroScale({ width: 562, height: 410 }, frame)).toBe(0.5);
  });

  it("fits the tighter side", () => {
    expect(heroScale({ width: 562, height: 820 }, frame)).toBe(0.5);
    expect(heroScale({ width: 1124, height: 205 }, frame)).toBe(0.25);
  });
});

describe("heroLocation", () => {
  const map = new PageMap([4, 2], 1);

  it("hands the reader the start on the cover", () => {
    expect(heroLocation(0, map)).toEqual({ unit: 0, progress: 0 });
  });

  it("points into the middle of the page the visitor turned to", () => {
    expect(heroLocation(1, map)).toEqual({ unit: 0, progress: 0.125 });
    expect(heroLocation(3, map)).toEqual({ unit: 0, progress: 0.625 });
    expect(heroLocation(5, map)).toEqual({ unit: 1, progress: 0.25 });
  });

  it("opens the last text page from the end page", () => {
    expect(heroLocation(7, map)).toEqual({ unit: 1, progress: 0.75 });
  });

  it("starts at the beginning of a book without pages", () => {
    expect(heroLocation(1, new PageMap([], 1))).toEqual({ unit: 0, progress: 0 });
  });
});
