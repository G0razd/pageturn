import { describe, expect, it } from "vitest";
import {
  classifyDevice,
  classifyFrames,
  effectiveTurn,
  flipWindow,
  isLight,
  paginationYieldEvery,
  pdfPixelRatio,
} from "../src/perf/policy.ts";

describe("classifyDevice", () => {
  it("calls a strong device fast", () => {
    expect(classifyDevice({ cores: 8, memoryGb: 8 })).toBe("fast");
    expect(classifyDevice({})).toBe("fast");
  });

  it("calls few cores slow", () => {
    expect(classifyDevice({ cores: 4, memoryGb: 8 })).toBe("slow");
    expect(classifyDevice({ cores: 5 })).toBe("fast");
  });

  it("calls low memory slow", () => {
    expect(classifyDevice({ cores: 8, memoryGb: 4 })).toBe("slow");
    expect(classifyDevice({ cores: 8, memoryGb: 8 })).toBe("fast");
  });

  it("calls data saver and reduced motion slow", () => {
    expect(classifyDevice({ cores: 8, saveData: true })).toBe("slow");
    expect(classifyDevice({ cores: 8, reducedMotion: true })).toBe("slow");
  });
});

describe("classifyFrames", () => {
  it("keeps a smooth 60 Hz run fast", () => {
    expect(classifyFrames(Array(30).fill(16.7))).toBe("fast");
  });

  it("downgrades a slow median", () => {
    expect(classifyFrames(Array(20).fill(30))).toBe("slow");
  });

  it("downgrades many dropped frames", () => {
    expect(classifyFrames([...Array(14).fill(16.7), ...Array(6).fill(60)])).toBe("slow");
  });

  it("forgives a few hitches", () => {
    expect(classifyFrames([...Array(18).fill(16.7), 80, 80])).toBe("fast");
  });

  it("needs enough frames to judge", () => {
    expect(classifyFrames([100, 100, 100])).toBe("fast");
  });
});

describe("isLight", () => {
  it("follows the device in auto", () => {
    expect(isLight("auto", "slow")).toBe(true);
    expect(isLight("auto", "fast")).toBe(false);
  });

  it("obeys an explicit choice", () => {
    expect(isLight("smooth", "slow")).toBe(false);
    expect(isLight("light", "fast")).toBe(true);
  });
});

describe("light mode policy", () => {
  it("shrinks the lazy window", () => {
    expect(flipWindow(true)).toEqual({ behind: 1, ahead: 2, keep: 6 });
    expect(flipWindow(false)).toEqual({ behind: 3, ahead: 6, keep: 14 });
  });

  it("caps the PDF pixel ratio at 1", () => {
    expect(pdfPixelRatio(3, true)).toBe(2);
    expect(pdfPixelRatio(1, true)).toBe(1.5);
    expect(pdfPixelRatio(1.75, true)).toBe(1.75);
    expect(pdfPixelRatio(1, false)).toBe(1.5);
    expect(pdfPixelRatio(3, false)).toBe(2.5);
  });

  it("yields more often while paginating", () => {
    expect(paginationYieldEvery(true)).toBe(1);
    expect(paginationYieldEvery(false)).toBe(4);
  });

  it("replaces the 3D turns with a slide in Light mode", () => {
    expect(effectiveTurn("curl", true)).toBe("slide");
    expect(effectiveTurn("book3d", true)).toBe("slide");
    expect(effectiveTurn("curl", false)).toBe("curl");
    expect(effectiveTurn("book3d", false)).toBe("book3d");
    expect(effectiveTurn("none", true)).toBe("none");
  });

  it("picks the turn for Auto from the device", () => {
    expect(effectiveTurn("auto", false)).toBe("curl");
    expect(effectiveTurn("auto", true)).toBe("slide");
    expect(effectiveTurn("auto", true, true)).toBe("none");
    expect(effectiveTurn("auto", false, true)).toBe("none");
  });

  it("keeps an explicit choice under reduced motion", () => {
    expect(effectiveTurn("curl", false, true)).toBe("curl");
    expect(effectiveTurn("slide", false, true)).toBe("slide");
  });
});
