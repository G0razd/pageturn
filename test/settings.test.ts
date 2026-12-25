import { describe, expect, it } from "vitest";
import {
  applyChange,
  DEFAULT_SETTINGS,
  geometryOptions,
  migrateSettings,
  ownTheme,
  stepScale,
  themeStyle,
  typographyKey,
  typographyStyle,
  type ReaderSettings,
} from "../src/reader/settings.ts";

const base: ReaderSettings = {
  layout: "custom",
  theme: "light",
  ownColors: null,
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
  view: "book",
  preset: null,
};

describe("typographyKey", () => {
  it("changes with every setting that re-paginates", () => {
    const patches: Partial<ReaderSettings>[] = [
      { layout: "original" },
      { font: "mono" },
      { scale: 1.2 },
      { lineHeight: 1.85 },
      { justify: false },
      { hyphenate: false },
      { paragraphSpacing: 1 },
      { wordSpacing: 0.1 },
      { marginX: 40 },
      { marginY: 60 },
      { pageWidth: 1200 },
      { spreadMode: "single" },
    ];
    const keys = new Set([
      typographyKey(base),
      ...patches.map((patch) => typographyKey({ ...base, ...patch })),
    ]);
    expect(keys.size).toBe(patches.length + 1);
  });

  it("ignores settings that need no new layout", () => {
    const changed = {
      ...base,
      theme: "black",
      bookColors: "publisher",
      pageTurn: "none",
      performance: "light",
      columnWidth: 70,
    } as const;
    expect(typographyKey(changed)).toBe(typographyKey(base));
  });
});

describe("typographyStyle", () => {
  it("maps the settings to CSS variables", () => {
    const style = typographyStyle({ ...base, hyphenate: false, paragraphSpacing: 1.2, wordSpacing: 0.15 });
    expect(style["--pt-hyphens"]).toBe("manual");
    expect(style["--pt-para"]).toBe("1.2em");
    expect(style["--pt-word"]).toBe("0.15em");
    expect(style["--pt-margin-x"]).toBe("28px");
    expect(style["--pt-column"]).toBe("40rem");
  });

  it("uses the dyslexia stack", () => {
    expect(typographyStyle({ ...base, font: "dyslexia" })["--pt-font"]).toBe(
      '"OpenDyslexic", "Comic Sans MS", sans-serif',
    );
  });

  it("leaves the font to the book for Publisher", () => {
    expect(typographyStyle({ ...base, font: "publisher" })["--pt-font"]).toBe("inherit");
  });

  it("leaves the line height to the book in Original only", () => {
    expect(typographyStyle({ ...base, layout: "original" })["--pt-line"]).toBe("normal");
    expect(typographyStyle(base)["--pt-line"]).toBe("1.6");
  });

  it("lifts the column cap at full width", () => {
    expect(typographyStyle({ ...base, columnWidth: 70 })["--pt-column"]).toBe("none");
  });
});

describe("geometryOptions", () => {
  it("picks the page settings", () => {
    expect(geometryOptions({ ...base, spreadMode: "double" })).toEqual({
      fontSize: 16.96,
      marginX: 28,
      marginY: 48,
      pageWidth: 760,
      spreadMode: "double",
    });
  });
});

describe("migrateSettings", () => {
  it("turns the old flip into the 3D book", () => {
    expect(migrateSettings({ pageTurn: "flip", scale: 1.2 })).toMatchObject({
      pageTurn: "book3d",
      scale: 1.2,
    });
  });

  it("keeps a known page turn", () => {
    expect(migrateSettings({ pageTurn: "curl" }).pageTurn).toBe("curl");
    expect(migrateSettings({ pageTurn: "slide" }).pageTurn).toBe("slide");
  });

  it("starts a new reader in Original without the case and parallax", () => {
    expect(migrateSettings(null)).toMatchObject({
      layout: "original",
      parallax: false,
      bookCase: false,
      cleanTitles: true,
    });
  });

  it("turns the old default case and parallax off once", () => {
    expect(migrateSettings({ parallax: true, bookCase: true })).toMatchObject({
      parallax: false,
      bookCase: false,
    });
  });

  it("keeps the case and parallax a reader turned on since", () => {
    expect(migrateSettings({ layout: "original", parallax: true, bookCase: true })).toMatchObject({
      parallax: true,
      bookCase: true,
    });
  });

  it("repairs broken toggles and keeps clean titles turned off", () => {
    expect(migrateSettings({ layout: "fit", parallax: "yes", bookCase: 0, cleanTitles: 1 })).toMatchObject({
      parallax: false,
      bookCase: false,
      cleanTitles: true,
    });
    expect(migrateSettings({ cleanTitles: false }).cleanTitles).toBe(false);
  });

  it("puts readers who had changed the typography on Custom and the rest on Original", () => {
    expect(migrateSettings({ scale: 1.2 })).toMatchObject({ layout: "custom", scale: 1.2 });
    expect(migrateSettings({ spreadMode: "single" }).layout).toBe("custom");
    expect(migrateSettings({ scale: 1, lineHeight: 1.6, theme: "dark" }).layout).toBe("original");
  });

  it("keeps a chosen layout and replaces an unknown one", () => {
    expect(migrateSettings({ layout: "fit", scale: 1.2 }).layout).toBe("fit");
    expect(migrateSettings({ layout: "poster" }).layout).toBe("original");
  });

  it("turns the old fixed sizes into automatic ones and keeps the sizes a reader chose", () => {
    const old = { layout: "custom", scale: 1, marginX: 28, marginY: 60, pageWidth: 760, columnWidth: 52 };
    expect(migrateSettings(old, false)).toMatchObject({
      version: 2,
      scale: "auto",
      marginX: "auto",
      marginY: 60,
      pageWidth: "auto",
      columnWidth: 52,
    });
  });

  it("keeps the margins a phone showed before, once", () => {
    const old = { layout: "custom", marginX: 60, marginY: 80, scale: 1.3 };
    const migrated = migrateSettings(old, true);
    expect(migrated).toMatchObject({ marginX: 40, marginY: 52, scale: 1.3 });
    expect(migrateSettings({ ...migrated }, true)).toEqual(migrated);
  });

  it("keeps a value that equals an old default once the reader sets it", () => {
    expect(migrateSettings({ version: 2, layout: "custom", marginX: 28, scale: 1 })).toMatchObject({
      marginX: 28,
      scale: 1,
    });
  });

  it("falls back to the automatic size for a broken one", () => {
    expect(migrateSettings({ version: 2, layout: "custom", marginX: null, scale: "big" })).toMatchObject({
      marginX: "auto",
      scale: "auto",
    });
  });

  it("remembers the preset in use and starts settings stored before presets without one", () => {
    expect(migrateSettings({ version: 2, layout: "fit", preset: "a" }).preset).toBe("a");
    expect(migrateSettings({ version: 2, layout: "fit" }).preset).toBeNull();
    expect(migrateSettings({ version: 2, layout: "fit", preset: 4 }).preset).toBeNull();
  });

  it("keeps a known book colours choice", () => {
    expect(migrateSettings({ bookColors: "publisher" }).bookColors).toBe("publisher");
    expect(migrateSettings({ bookColors: "theme" }).bookColors).toBe("theme");
  });

  it("sets book colours to Auto for settings stored before them or an unknown value", () => {
    expect(migrateSettings({ theme: "dark" }).bookColors).toBe("auto");
    expect(migrateSettings({ bookColors: "rainbow" }).bookColors).toBe("auto");
    expect(migrateSettings({ bookColors: null }).bookColors).toBe("auto");
    expect(DEFAULT_SETTINGS.bookColors).toBe("auto");
  });

  it("brings the reader's own colours back and drops a broken pair", () => {
    const ownColors = { background: "#cfe8cf", text: "#102010" };
    expect(migrateSettings({ layout: "fit", theme: "own", ownColors })).toMatchObject({
      theme: "own",
      ownColors,
    });
    expect(migrateSettings({ layout: "fit", theme: "sepia", ownColors })).toMatchObject({
      theme: "sepia",
      ownColors,
    });
    expect(migrateSettings({ layout: "fit", theme: "own", ownColors: { background: "blue" } })).toMatchObject(
      {
        theme: "light",
        ownColors: null,
      },
    );
    expect(migrateSettings({ layout: "fit", theme: "neon" }).theme).toBe("light");
  });

  it("falls back to Auto for a missing or unknown page turn", () => {
    expect(migrateSettings(null).pageTurn).toBe("auto");
    expect(migrateSettings({ pageTurn: "wobble" }).pageTurn).toBe("auto");
    expect(DEFAULT_SETTINGS.pageTurn).toBe("auto");
  });
});

describe("applyChange", () => {
  const shown = { ...migrateSettings(null, false), view: "scroll" } as const;

  it("keeps what another tab stored since this one opened", () => {
    const stored = { ...shown, theme: "sepia", marginX: 40, view: "book" } as const;
    const next = applyChange(shown, stored, { lineHeight: 1.4 });
    expect(next.stored).toMatchObject({ theme: "sepia", marginX: 40, lineHeight: 1.4, view: "book" });
    expect(next.shown).toMatchObject({ theme: "sepia", marginX: 40, lineHeight: 1.4 });
  });

  it("leaves this tab in its own view until the reader switches it", () => {
    const stored = { ...shown, view: "book" } as const;
    expect(applyChange(shown, stored, { lineHeight: 1.4 }).shown.view).toBe("scroll");
    const switched = applyChange(stored, stored, { view: "scroll" });
    expect(switched.shown.view).toBe("scroll");
    expect(switched.stored.view).toBe("scroll");
  });

  it("works out a change from the stored settings", () => {
    const stored = { ...shown, wordSpacing: 0.1 };
    const next = applyChange(shown, stored, ({ wordSpacing }) => ({ wordSpacing: wordSpacing * 2 }));
    expect(next.stored.wordSpacing).toBe(0.2);
  });
});

describe("own colours", () => {
  it("start from the theme in use, then from the last pair", () => {
    expect(ownTheme({ theme: "sepia", ownColors: null })).toEqual({
      theme: "own",
      ownColors: { background: "#f5ead3", text: "#3b2d1e" },
    });
    const ownColors = { background: "#cfe8cf", text: "#102010" };
    expect(ownTheme({ theme: "dark", ownColors })).toEqual({ theme: "own", ownColors });
  });

  it("colour the reader only while they are chosen", () => {
    const ownColors = { background: "#cfe8cf", text: "#102010" };
    expect(themeStyle({ theme: "own", ownColors })).toMatchObject({
      "--paper": "#cfe8cf",
      "--ink": "#102010",
    });
    expect(themeStyle({ theme: "sepia", ownColors })).toEqual({});
  });
});

describe("stepScale", () => {
  it("steps the text size by a tenth", () => {
    expect(stepScale(1, 1)).toBe(1.1);
    expect(stepScale(1.3, -1)).toBe(1.2);
  });

  it("stays between 70 % and 200 %", () => {
    expect(stepScale(0.7, -1)).toBe(0.7);
    expect(stepScale(2, 1)).toBe(2);
  });
});
