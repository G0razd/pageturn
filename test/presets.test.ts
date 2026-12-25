import { describe, expect, it } from "vitest";
import {
  addPreset,
  applyPreset,
  deletePreset,
  overwritePreset,
  presetChanged,
  presetSettings,
  renamePreset,
  restorePreset,
  storedPresets,
  type Preset,
} from "../src/reader/presets.ts";
import { pageGeometry } from "../src/reader/layout.ts";
import { shownSettings } from "../src/reader/layoutMode.ts";
import {
  geometryOptions,
  migrateSettings,
  shownLimits,
  withinLimits,
  type SavedSettings,
} from "../src/reader/settings.ts";

const evening: SavedSettings = {
  ...migrateSettings(null, false),
  layout: "custom",
  theme: "own",
  ownColors: { background: "#203040", text: "#f0f0e0" },
  font: "sans",
  scale: 1.2,
  marginX: 80,
  marginY: 90,
  view: "scroll",
  performance: "light",
};
const plain = migrateSettings(null, false);

const names = (presets: Preset[]) => presets.map(({ name }) => name);
const two = addPreset(addPreset([], "a", "Evening", evening), "b", "Plain", plain);

describe("saving a preset", () => {
  it("keeps the look and leaves out the view and the performance of the device", () => {
    const [preset] = addPreset([], "a", "  Evening \n reading ", evening);
    expect(preset).toMatchObject({
      id: "a",
      name: "Evening reading",
      settings: {
        theme: "own",
        ownColors: { background: "#203040", text: "#f0f0e0" },
        marginX: 80,
        marginY: 90,
        columnWidth: "auto",
      },
    });
    expect(preset!.settings).not.toHaveProperty("view");
    expect(preset!.settings).not.toHaveProperty("performance");
    expect(preset!.settings).not.toHaveProperty("preset");
  });

  it("numbers a name that is taken and refuses an empty one", () => {
    expect(names(addPreset(two, "c", "evening", plain))).toEqual(["Evening", "Plain", "evening 2"]);
    expect(names(addPreset(two, "c", "   ", plain))).toEqual(["Evening", "Plain"]);
  });

  it("cuts a long name at 40 characters", () => {
    expect(names(addPreset([], "c", "x".repeat(60), plain))).toEqual(["x".repeat(40)]);
  });
});

describe("a long name that is taken", () => {
  it("keeps its number within 40 characters", () => {
    const long = addPreset([], "a", "x".repeat(40), plain);
    expect(names(addPreset(long, "b", "x".repeat(40), plain))[1]).toBe(`${"x".repeat(38)} 2`);
  });
});

describe("changing the list", () => {
  it("renames one preset, to its own name in another case too", () => {
    expect(names(renamePreset(two, "a", "Night"))).toEqual(["Night", "Plain"]);
    expect(names(renamePreset(two, "a", "EVENING"))).toEqual(["EVENING", "Plain"]);
    expect(names(renamePreset(two, "a", "plain"))).toEqual(["plain 2", "Plain"]);
    expect(names(renamePreset(two, "a", " "))).toEqual(["Evening", "Plain"]);
  });

  it("overwrites only the chosen preset", () => {
    const next = overwritePreset(two, "a", { ...evening, marginX: 30 });
    expect(next[0]).toMatchObject({ id: "a", name: "Evening", settings: { marginX: 30, marginY: 90 } });
    expect(next[1]!.settings.marginX).toBe("auto");
  });

  it("deletes a preset and puts it back where it was", () => {
    const left = deletePreset(two, "a");
    expect(names(left)).toEqual(["Plain"]);
    expect(names(restorePreset(left, two[0]!, 0))).toEqual(["Evening", "Plain"]);
    expect(names(restorePreset(two, two[0]!, 0))).toEqual(["Evening", "Plain"]);
  });
});

describe("using a preset", () => {
  it("gives the same preset back after it is applied, stored and read", () => {
    const applied = { ...plain, ...applyPreset(two[0]!) };
    const read = migrateSettings(JSON.parse(JSON.stringify(applied)) as Record<string, unknown>, true);
    expect(read).toMatchObject({ preset: "a", theme: "own", marginX: 80, view: "book", performance: "auto" });
    expect(presetSettings(read)).toEqual(two[0]!.settings);
    expect(presetChanged(two[0]!, read)).toBe(false);
  });

  it("leaves the reader's own colours alone when it does not use them", () => {
    const ownColors = { background: "#cfe8cf", text: "#102010" };
    const applied: SavedSettings = { ...plain, ownColors, ...applyPreset(two[1]!) };
    expect(applied.ownColors).toEqual({ background: "#cfe8cf", text: "#102010" });
    expect(presetChanged(two[1]!, applied)).toBe(false);
  });

  it("counts a changed setting, not a changed view", () => {
    expect(presetChanged(two[0]!, { ...evening, marginX: 78 })).toBe(true);
    expect(
      presetChanged(two[0]!, { ...evening, ownColors: { background: "#203040", text: "#ffffff" } }),
    ).toBe(true);
    const otherView: SavedSettings = { ...evening, view: "book", performance: "smooth" };
    expect(presetChanged(two[0]!, otherView)).toBe(false);
  });

  it("keeps a wide-screen preset readable on a phone and as saved", () => {
    const [preset] = two;
    const before = JSON.stringify(preset);
    const applied: SavedSettings = { ...plain, ...applyPreset(preset!) };
    const pageOn = (width: number, height: number) => {
      const shown = shownSettings(applied, 1, { width, height: height + 104, view: "book" });
      const limited = withinLimits(shown, shownLimits(shown, { width, height }));
      const { pageWidth } = pageGeometry(width, height, geometryOptions(limited));
      return { side: limited.marginX, top: limited.marginY, text: pageWidth - 2 * limited.marginX };
    };
    expect(pageOn(1920, 976)).toMatchObject({ side: 80, top: 90 });
    expect(pageOn(390, 740)).toEqual({ side: 52, top: 90, text: 286 });
    expect(JSON.stringify(preset)).toBe(before);
    expect(presetChanged(preset!, applied)).toBe(false);
  });
});

describe("storedPresets", () => {
  it("reads back what was written", () => {
    expect(storedPresets(JSON.parse(JSON.stringify(two)))).toEqual(two);
  });

  it("drops broken entries and repairs broken settings", () => {
    const stored = [
      null,
      { id: "a", name: "Evening" },
      { id: 4, name: "Number", settings: {} },
      { id: "c", name: " ", settings: {} },
      { id: "d", name: "Kept", settings: { layout: "custom", marginX: 28, theme: "neon", scale: "big" } },
      { id: "d", name: "Twice", settings: {} },
    ];
    const read = storedPresets(stored);
    expect(names(read)).toEqual(["Kept"]);
    expect(read[0]!.settings).toMatchObject({ marginX: 28, theme: "light", scale: "auto" });
    expect(storedPresets({ a: 1 })).toEqual([]);
  });
});
