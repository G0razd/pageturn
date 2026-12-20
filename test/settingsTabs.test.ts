import { describe, expect, it } from "vitest";
import type { ReaderSettings } from "../src/reader/settings.ts";
import {
  pinnedSettings,
  resolveTab,
  stepTab,
  tabResetPatch,
  tabSettings,
  visibleTabs,
  type TabContext,
} from "../src/reader/settingsTabs.ts";

const reflowBook: TabContext = { reflow: true, view: "book" };
const reflowScroll: TabContext = { reflow: true, view: "scroll" };
const pagedBook: TabContext = { reflow: false, view: "book" };
const pagedScroll: TabContext = { reflow: false, view: "scroll" };

describe("visibleTabs", () => {
  it("shows every tab for a reflow book", () => {
    expect(visibleTabs(reflowBook)).toEqual(["theme", "text", "spacing", "page", "motion"]);
  });

  it("hides the text tabs for paged books", () => {
    expect(visibleTabs(pagedBook)).toEqual(["theme", "page", "motion"]);
    expect(visibleTabs(pagedScroll)).toEqual(["theme", "page", "motion"]);
  });
});

describe("tabSettings", () => {
  it("groups text settings", () => {
    expect(tabSettings("text", reflowBook)).toEqual(["font", "lineHeight", "justify", "hyphenate"]);
  });

  it("groups spacing settings", () => {
    expect(tabSettings("spacing", reflowScroll)).toEqual([
      "paragraphSpacing",
      "wordSpacing",
      "marginX",
      "marginY",
    ]);
  });

  it("switches page settings with the view", () => {
    expect(tabSettings("page", reflowBook)).toEqual(["pageWidth", "spreadMode", "bookCase"]);
    expect(tabSettings("page", pagedScroll)).toEqual(["columnWidth"]);
  });

  it("puts clean titles in the theme tab", () => {
    expect(tabSettings("theme", pagedScroll)).toEqual(["theme", "cleanTitles"]);
  });

  it("offers book colours only for reflow books, which carry their own", () => {
    expect(tabSettings("theme", reflowBook)).toEqual(["theme", "bookColors", "cleanTitles"]);
    expect(tabSettings("theme", pagedBook)).toEqual(["theme", "cleanTitles"]);
  });

  it("offers page turn only in the book view", () => {
    expect(tabSettings("motion", pagedBook)).toEqual(["pageTurn", "parallax", "performance"]);
    expect(tabSettings("motion", reflowScroll)).toEqual(["performance"]);
  });
});

describe("resolveTab", () => {
  it("keeps a stored tab that is visible", () => {
    expect(resolveTab("motion", ["theme", "page", "motion"])).toBe("motion");
  });

  it("falls back to the first tab when the stored one is hidden or unknown", () => {
    expect(resolveTab("text", ["theme", "page", "motion"])).toBe("theme");
    expect(resolveTab(null, ["theme", "page"])).toBe("theme");
  });
});

describe("stepTab", () => {
  it("wraps around both ways", () => {
    const tabs = visibleTabs(reflowBook);
    expect(stepTab(tabs, "motion", 1)).toBe("theme");
    expect(stepTab(tabs, "theme", -1)).toBe("motion");
    expect(stepTab(tabs, "text", 1)).toBe("spacing");
  });
});

describe("tabResetPatch", () => {
  const defaults = {
    theme: "light",
    bookColors: "auto",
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
    pageTurn: "auto",
    parallax: true,
    bookCase: true,
    cleanTitles: true,
    performance: "auto",
    view: "scroll",
  } satisfies ReaderSettings;

  it("resets only the settings of the tab", () => {
    expect(tabResetPatch("motion", reflowScroll, defaults)).toEqual({ performance: "auto" });
    expect(tabResetPatch("page", reflowBook, defaults)).toEqual({
      pageWidth: 760,
      spreadMode: "auto",
      bookCase: true,
    });
  });

  it("resets the pinned text size with the text tab", () => {
    expect(tabResetPatch("text", reflowBook, defaults)).toEqual({
      scale: 1,
      font: "serif",
      lineHeight: 1.6,
      justify: true,
      hyphenate: true,
    });
  });
});

describe("pinnedSettings", () => {
  it("pins text size above the tabs for reflowable books", () => {
    expect(pinnedSettings(reflowBook)).toEqual(["scale"]);
    expect(pinnedSettings(reflowScroll)).toEqual(["scale"]);
  });

  it("pins nothing for fixed-layout books", () => {
    expect(pinnedSettings(pagedBook)).toEqual([]);
  });
});
