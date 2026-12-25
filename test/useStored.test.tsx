// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addPreset } from "../src/reader/presets.ts";
import { useSettings } from "../src/reader/settings.ts";
import { usePresets } from "../src/reader/usePresets.ts";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let settings: ReturnType<typeof useSettings>;
let presets: ReturnType<typeof usePresets>;
let unmount: () => void;

function Tab() {
  settings = useSettings();
  presets = usePresets();
  return null;
}

const stored = (key: string) => JSON.parse(localStorage.getItem(key)!) as unknown;

function anotherTabStores(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
  act(() => void window.dispatchEvent(new StorageEvent("storage", { key })));
}

function open() {
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Tab />));
  unmount = () => act(() => root.unmount());
}

beforeEach(() => {
  localStorage.clear();
  open();
});

afterEach(() => {
  vi.restoreAllMocks();
  unmount();
});

describe("useSettings", () => {
  it("shows what another tab stored and stays in its own view", () => {
    act(() => settings[1]({ view: "scroll" }));
    anotherTabStores("pageturn-settings", { ...settings[0], theme: "sepia", view: "book" });
    expect(settings[0]).toMatchObject({ theme: "sepia", view: "scroll" });
  });

  it("keeps earlier changes when the browser cannot store them", () => {
    act(() => settings[1]({ theme: "light" }));
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    act(() => settings[1]({ theme: "sepia" }));
    act(() => settings[1]({ lineHeight: 1.4 }));
    expect(settings[0]).toMatchObject({ theme: "sepia", lineHeight: 1.4 });
    full.mockRestore();
    act(() => settings[1]({ wordSpacing: 0.1 }));
    expect(stored("pageturn-settings")).toMatchObject({ theme: "sepia", lineHeight: 1.4, wordSpacing: 0.1 });
  });
});

describe("usePresets", () => {
  it("keeps a preset the browser could not store after the panel closes and opens", () => {
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    act(() => presets[1]((list) => addPreset(list, "a", "Kept", settings[0])));
    unmount();
    open();
    expect(presets[0].map(({ name }) => name)).toEqual(["Kept"]);
    full.mockRestore();
    act(() => presets[1]((list) => list));
    expect(stored("pageturn-presets")).toHaveLength(1);
  });

  it("adds to the list another tab stored, even before this tab heard of it", () => {
    const other = addPreset([], "a", "Other tab", settings[0]);
    localStorage.setItem("pageturn-presets", JSON.stringify(other));
    act(() => presets[1]((list) => addPreset(list, "b", "This tab", settings[0])));
    expect(presets[0].map(({ name }) => name)).toEqual(["Other tab", "This tab"]);
    expect(stored("pageturn-presets")).toHaveLength(2);
  });

  it("shows a preset another tab saved and forgets the list when storage is cleared", () => {
    anotherTabStores("pageturn-presets", addPreset([], "a", "Other tab", settings[0]));
    expect(presets[0].map(({ name }) => name)).toEqual(["Other tab"]);
    localStorage.clear();
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: null })));
    expect(presets[0]).toEqual([]);
  });
});
