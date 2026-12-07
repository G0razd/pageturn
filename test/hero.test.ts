import { describe, expect, it } from "vitest";
import { heroGeometry, heroGoesLive, heroLocation } from "../src/library/hero.ts";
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
  it("shows a spread in a landscape stage", () => {
    expect(heroGeometry(500, 357)).toEqual({
      pageWidth: 250,
      pageHeight: 357,
      spread: true,
      padX: 20,
      padTop: 42,
      padBottom: 38,
      contentWidth: 210,
      contentHeight: 277,
      gap: 40,
    });
  });

  it("shows a single page in a portrait stage", () => {
    const geometry = heroGeometry(230, 329);
    expect(geometry.spread).toBe(false);
    expect(geometry.pageWidth).toBe(230);
    expect(geometry.padX).toBe(18);
    expect(geometry.contentWidth).toBe(194);
  });

  it("keeps a minimum side margin on a tiny page", () => {
    expect(heroGeometry(120, 170).padX).toBe(14);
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
