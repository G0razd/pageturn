import { describe, expect, it } from "vitest";
import { pageStrip, placeTop, stripPlace } from "../src/reader/pageStrip.ts";

const strip = pageStrip([0.5, 2, 2, 2, 0.5], 400, 16);

describe("pageStrip", () => {
  it("gives every page the height of its own shape", () => {
    expect(strip).toEqual({ heights: [800, 200, 200, 200, 800], tops: [0, 816, 1032, 1248, 1464] });
  });
});

describe("stripPlace", () => {
  it("reads the page at a third of the screen", () => {
    expect(stripPlace(strip, 600, 600, null).page).toBe(0);
    expect(stripPlace(strip, 616, 600, null)).toEqual({ page: 1, share: -1 });
    expect(stripPlace(strip, 916, 600, null).page).toBe(2);
  });

  it("keeps the page it was sent to while that page is on the screen", () => {
    expect(stripPlace(strip, 816, 900, null).page).toBe(2);
    expect(stripPlace(strip, 816, 900, 1)).toEqual({ page: 1, share: 0 });
    expect(stripPlace(strip, 1015, 900, 1).page).toBe(1);
  });

  it("reads the screen once the page it was sent to is off it", () => {
    expect(stripPlace(strip, 1016, 900, 1).page).toBe(3);
    expect(stripPlace(strip, 0, 600, 2).page).toBe(0);
  });

  it("stays on the first page above the start", () => {
    expect(stripPlace(strip, -500, 600, null).page).toBe(0);
  });
});

describe("placeTop", () => {
  it("finds the same part of the page after its height changed", () => {
    expect(placeTop(strip, { page: 2, share: 0.25 })).toBe(1082);
    expect(placeTop(pageStrip([0.5, 0.5, 0.5, 0.5, 0.5], 400, 16), { page: 2, share: 0.25 })).toBe(1832);
  });
});
