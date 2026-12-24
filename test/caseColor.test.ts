import { describe, expect, it } from "vitest";
import { averageColor, fitCaseColor } from "../src/reader/caseColor.ts";

describe("averageColor", () => {
  it("averages each channel", () => {
    expect(averageColor([200, 0, 30, 255, 100, 50, 10, 255])).toEqual([150, 25, 20, 1]);
  });

  it("skips transparent pixels", () => {
    expect(averageColor([200, 0, 30, 0, 100, 50, 10, 255])).toEqual([100, 50, 10, 1]);
  });

  it("has no colour for an empty or fully transparent picture", () => {
    expect(averageColor([])).toBeNull();
    expect(averageColor([1, 2, 3, 0])).toBeNull();
  });
});

describe("fitCaseColor", () => {
  it("keeps a colour that stands out from light and dark pages", () => {
    expect(fitCaseColor([120, 60.4, 40, 1])).toEqual([120, 60, 40, 1]);
  });

  it("darkens a white cover to a mid grey", () => {
    expect(fitCaseColor([255, 255, 255, 1])).toEqual([149, 149, 149, 1]);
  });

  it("darkens a pale cover without losing its hue", () => {
    expect(fitCaseColor([240, 220, 160, 1])).toEqual([162, 148, 107, 1]);
  });

  it("lifts a black cover off a black page", () => {
    expect(fitCaseColor([0, 0, 0, 1])).toEqual([48, 48, 48, 1]);
  });
});
