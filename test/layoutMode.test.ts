import { describe, expect, it } from "vitest";
import { bookTypeCss, settingsPatch, shownSettings } from "../src/reader/layoutMode.ts";
import { DEFAULT_SETTINGS, type ReaderSettings, type SavedSettings } from "../src/reader/settings.ts";

const own = {
  font: "mono",
  scale: 1.5,
  lineHeight: 1.85,
  justify: false,
  hyphenate: false,
  paragraphSpacing: 1.4,
  wordSpacing: 0.2,
  marginX: 60,
  marginY: 70,
  pageWidth: 1200,
  columnWidth: 60,
  spreadMode: "single",
} as const;

const saved = (layout: ReaderSettings["layout"]): SavedSettings => ({
  ...DEFAULT_SETTINGS,
  ...own,
  theme: "sepia",
  layout,
});

const originalLook = {
  font: "publisher",
  scale: 1,
  lineHeight: 1.4,
  justify: false,
  hyphenate: false,
  paragraphSpacing: 1,
  wordSpacing: 0,
  marginX: 28,
  marginY: 48,
  pageWidth: 760,
  columnWidth: 40,
  spreadMode: "auto",
};

describe("shownSettings", () => {
  it("ignores every typography setting in Original", () => {
    expect(shownSettings(saved("original"))).toMatchObject({ ...originalLook, theme: "sepia" });
  });

  it("takes the text size of the book in Original only", () => {
    expect(shownSettings(saved("original"), 0.9).scale).toBe(0.9);
    expect(shownSettings(saved("fit"), 0.9).scale).toBe(1);
    expect(shownSettings(saved("custom"), 0.9).scale).toBe(1.5);
  });

  it("shows the tuned layout in Fit", () => {
    expect(shownSettings(saved("fit"))).toMatchObject({
      font: "serif",
      scale: 1,
      lineHeight: 1.6,
      justify: true,
      hyphenate: true,
      paragraphSpacing: 0.7,
      wordSpacing: 0,
      marginX: 28,
      marginY: 48,
      pageWidth: 760,
      columnWidth: 40,
      spreadMode: "auto",
      theme: "sepia",
    });
  });

  it("applies the reader's own settings in Custom", () => {
    expect(shownSettings(saved("custom"))).toMatchObject(own);
  });
});

describe("settingsPatch", () => {
  it("moves Original to Custom when the text is enlarged and keeps the rest of the look", () => {
    expect(settingsPatch(saved("original"), { scale: 1.1 })).toEqual({
      ...originalLook,
      marginX: "auto",
      marginY: "auto",
      pageWidth: "auto",
      columnWidth: "auto",
      scale: 1.1,
      layout: "custom",
    });
  });

  it("keeps the shown text size when another control changes", () => {
    const wide = { width: 1920, height: 950, view: "book" } as const;
    for (const [layout, scale] of [
      ["original", 0.99],
      ["fit", 1.1],
    ] as const) {
      const before = saved(layout);
      const after = { ...before, ...settingsPatch(before, { justify: true }, 0.9, wide) };
      expect(after).toMatchObject({ justify: true, layout: "custom" });
      expect(shownSettings(before, 0.9, wide).scale).toBe(scale);
      expect(shownSettings(after, 0.9, wide).scale).toBe(scale);
    }
  });

  it("leaves the text size automatic when the reader changes something else", () => {
    expect(settingsPatch(saved("original"), { marginX: 40 }, 0.9).scale).toBe("auto");
    expect(settingsPatch(saved("fit"), { marginX: 40 }).scale).toBe("auto");
  });

  it("moves Fit to Custom from the tuned layout", () => {
    expect(settingsPatch(saved("fit"), { marginX: 40 })).toMatchObject({
      font: "serif",
      lineHeight: 1.6,
      marginX: 40,
      layout: "custom",
    });
  });

  it("leaves changes outside the typography alone", () => {
    expect(settingsPatch(saved("original"), { theme: "dark" })).toEqual({ theme: "dark" });
  });

  it("brings the saved settings back when Custom is chosen", () => {
    expect(settingsPatch(saved("fit"), { layout: "custom" })).toEqual({ layout: "custom" });
  });

  it("changes one setting at a time in Custom", () => {
    expect(settingsPatch(saved("custom"), { scale: 1.6 })).toEqual({ scale: 1.6 });
  });

  it("does not treat a reset with a layout in it as a typography change", () => {
    expect(settingsPatch(saved("fit"), { layout: "original", scale: 1 })).toEqual({
      layout: "original",
      scale: 1,
    });
  });
});

describe("bookTypeCss", () => {
  const book = { fontCss: "p { font-family: Caslon; }", lineCss: "p { line-height: 1.2; }" };

  it("gives Original the book's typefaces and line heights", () => {
    expect(bookTypeCss(book, { layout: "original", font: "publisher" })).toBe(
      "p { font-family: Caslon; }\np { line-height: 1.2; }",
    );
  });

  it("gives Custom only the typefaces, when Publisher is the font", () => {
    expect(bookTypeCss(book, { layout: "custom", font: "publisher" })).toBe("p { font-family: Caslon; }");
    expect(bookTypeCss(book, { layout: "custom", font: "mono" })).toBe("");
  });

  it("gives Fit nothing", () => {
    expect(bookTypeCss(book, { layout: "fit", font: "serif" })).toBe("");
  });
});
