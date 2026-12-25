import { describe, expect, it } from "vitest";
import { autoLayout } from "../src/reader/autoLayout.ts";
import { charsPerLine, stagePage } from "../src/reader/layout.ts";
import { resolveAuto, settingsPatch, shownSettings } from "../src/reader/layoutMode.ts";
import { DEFAULT_SETTINGS, geometryOptions, shownLimits, withinLimits } from "../src/reader/settings.ts";

describe("autoLayout", () => {
  it.each([
    ["the smallest phone", 320, 568, 0.95, 18, 40, 12, 40],
    ["a small phone", 360, 740, 1, 20, 40, 12, 40],
    ["a phone", 390, 844, 1, 22, 40, 12, 40],
    ["a large phone", 430, 932, 1, 24, 40, 12, 40],
    ["a phone on its side", 740, 360, 1, 24, 20, 10, 40],
    ["a large phone on its side", 932, 430, 1, 24, 20, 10, 40],
    ["a low window with a short page area", 820, 520, 1, 24, 20, 10, 40],
    ["a tablet", 768, 1024, 1.05, 40, 52, 24, 40],
    ["a tablet on its side", 1024, 768, 1, 28, 48, 24, 40],
    ["a laptop", 1366, 768, 1, 28, 48, 24, 40],
    ["a wide but low window", 1920, 899, 1, 28, 48, 24, 40],
    ["a wide screen", 1920, 950, 1.1, 48, 56, 24, 44],
  ])("suits %s", (_name, width, height, scale, marginX, bookY, scrollY, columnWidth) => {
    const shared = { scale, marginX, columnWidth, pageWidth: 760 };
    expect(autoLayout({ width, height, view: "book" })).toEqual({ ...shared, marginY: bookY });
    expect(autoLayout({ width, height, view: "scroll" })).toEqual({ ...shared, marginY: scrollY });
  });

  it.each([
    [320, 568, 1, 35],
    [360, 740, 1, 38],
    [390, 844, 1, 41],
    [740, 360, 2, 37],
    [844, 390, 2, 43],
    [768, 1024, 1, 60],
    [1024, 768, 2, 44],
    [1366, 768, 2, 44],
    [1920, 950, 2, 50],
  ])("gives a %i x %i screen %i page(s) of about %i characters a line", (width, height, pages, chars) => {
    const settings = shownSettings({ ...DEFAULT_SETTINGS, layout: "fit" }, 1, {
      width,
      height,
      view: "book",
    });
    const options = geometryOptions(settings);
    const page = stagePage(width, height - 104, options);
    expect(page.spread ? 2 : 1).toBe(pages);
    expect(charsPerLine(page.contentWidth, options.fontSize)).toBe(chars);
  });
});

describe("automatic and chosen values", () => {
  const phone = { width: 390, height: 844, view: "book" } as const;
  const sideways = { width: 844, height: 390, view: "book" } as const;

  it("follows the screen until the reader sets a value", () => {
    const saved = { ...DEFAULT_SETTINGS, ...settingsPatch(DEFAULT_SETTINGS, { marginX: 36 }, 1, phone) };
    expect(saved).toMatchObject({ layout: "custom", marginX: 36, marginY: "auto", scale: "auto" });
    expect(shownSettings(saved, 1, phone)).toMatchObject({ marginX: 36, marginY: 40 });
    expect(shownSettings(saved, 1, sideways)).toMatchObject({ marginX: 36, marginY: 20 });
  });

  it("scales the book's own text size with the screen", () => {
    const wide = { width: 1920, height: 950, view: "book" } as const;
    expect(shownSettings(DEFAULT_SETTINGS, 0.9, wide).scale).toBe(0.99);
    expect(shownSettings(DEFAULT_SETTINGS, 0.9, phone).scale).toBe(0.9);
  });

  it("resolves the sizes a fixed-layout book uses", () => {
    expect(resolveAuto({ ...DEFAULT_SETTINGS, pageWidth: 600 }, phone)).toMatchObject({
      pageWidth: 600,
      columnWidth: 40,
    });
  });
});

describe("margins at any screen, view and slider value", () => {
  const screens = [
    [320, 568],
    [360, 740],
    [390, 844],
    [740, 360],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1366, 768],
    [1920, 950],
  ] as const;

  it("never leaves less than a readable line or three fifths of the height", () => {
    for (const [width, height] of screens)
      for (const view of ["book", "scroll"] as const)
        for (const scale of [0.7, 1, 2])
          for (const marginX of [4, 28, 80])
            for (const columnWidth of [30, 70]) {
              const stage = { width, height: height - 104 };
              const chosen = { layout: "custom", view, scale, marginX, marginY: 96, columnWidth } as const;
              const settings = resolveAuto({ ...DEFAULT_SETTINGS, ...chosen }, { width, height, view });
              const shown = withinLimits(settings, shownLimits(settings, stage));
              const { fontSize, ...options } = geometryOptions(shown);
              const page = stagePage(stage.width, stage.height, { ...options, fontSize });
              const column = columnWidth === 70 ? width : Math.min(width, 480);
              const [outer, tall] =
                view === "book" ? [page.pageWidth, page.pageHeight] : [column, stage.height];
              const text = outer - shown.marginX * 2;
              const context = JSON.stringify({ width, view, scale, marginX, columnWidth, text });
              expect(text >= Math.min(14 * fontSize, outer * 0.75) - 1, context).toBe(true);
              expect(tall - shown.marginY * 2, context).toBeGreaterThanOrEqual(tall * 0.6);
              if (view === "book") expect(page.padX, context).toBe(shown.marginX);
            }
  });

  it("keeps the saved margin and shows what fits", () => {
    const settings = resolveAuto(
      { ...DEFAULT_SETTINGS, layout: "custom", marginX: 80, marginY: 96 },
      { width: 360, height: 740, view: "book" },
    );
    const limits = shownLimits(settings, { width: 360, height: 636 });
    expect(limits).toEqual({ marginX: 60, marginY: 126 });
    expect(withinLimits(settings, limits)).toMatchObject({ marginX: 60, marginY: 96 });
    expect(settings.marginX).toBe(80);
  });
});
