import { describe, expect, it, vi } from "vitest";
import {
  activatePlugins,
  contributions,
  decorationCss,
  decorationStyles,
  matchShortcut,
  pluginTranslate,
} from "../src/plugins/registry.ts";
import type { PluginParts, PluginReader, ReaderPlugin } from "../src/plugins/types.ts";
import { MESSAGES } from "../src/i18n/messages/all.ts";
import { registerMessages } from "../src/i18n/messages/index.ts";

registerMessages(MESSAGES);

const reader = {} as PluginReader;
const plugin = (id: string, parts: PluginParts = {}): ReaderPlugin => ({ id, setup: () => parts });
const activate = (...plugins: ReaderPlugin[]) => activatePlugins(plugins, () => reader);

describe("activatePlugins", () => {
  it("sets each plugin up once with its own reader", () => {
    const setup = vi.fn(() => ({}));
    const own = { ...reader };
    activatePlugins([{ id: "notes", setup }], () => own);
    expect(setup).toHaveBeenCalledTimes(1);
    expect(setup.mock.lastCall?.at(0)).toBe(own);
  });

  it("refuses two plugins with one id", () => {
    expect(() => activate(plugin("notes"), plugin("notes"))).toThrow('Two plugins have the id "notes"');
  });

  it("refuses names that would break a highlight name", () => {
    expect(() => activate(plugin("My Notes"))).toThrow('Plugin id "My Notes"');
    expect(() => activate(plugin("notes", { decorations: { "a b": "" } }))).toThrow('Decoration name "a b"');
  });
});

describe("contributions", () => {
  it("keeps the order of the plugins and makes ids unique across them", () => {
    const panel = { id: "list", title: "List", Content: () => null };
    const active = activate(
      plugin("notes", { panels: [panel] }),
      plugin("empty"),
      plugin("tags", { panels: [panel] }),
    );
    expect(contributions(active, "panels").map(({ key, title }) => [key, title])).toEqual([
      ["notes/list", "List"],
      ["tags/list", "List"],
    ]);
  });
});

describe("pluginTranslate", () => {
  const messages = {
    en: { mark: "Mark", only: "Only English", count: { one: "{count} mark", other: "{count} marks" } },
    cs: { mark: "Označit", "reader.search": "Hledej" },
  };

  it("uses the reader's language, then the plugin's English, then the reader's own texts", () => {
    expect(pluginTranslate(messages, "cs", "mark")).toBe("Označit");
    expect(pluginTranslate(messages, "cs", "only")).toBe("Only English");
    expect(pluginTranslate(messages, "de", "reader.search")).toBe("Suche");
  });

  it("lets a plugin replace a text of the reader for itself", () => {
    expect(pluginTranslate(messages, "cs", "reader.search")).toBe("Hledej");
  });

  it("fills in plurals and shows an unknown key as it is", () => {
    expect(pluginTranslate(messages, "cs", "count", { count: 1 })).toBe("1 mark");
    expect(pluginTranslate(messages, "cs", "count", { count: 3 })).toBe("3 marks");
    expect(pluginTranslate(undefined, "en", "Plain label")).toBe("Plain label");
  });
});

describe("matchShortcut", () => {
  const find = { key: "f", ctrl: true, run: () => undefined };
  const mark = { key: "m", run: () => undefined };
  const keys = { ctrlKey: false, metaKey: false, altKey: false };

  it("tells a key from the same key with Ctrl or Cmd", () => {
    expect(matchShortcut([find, mark], { ...keys, key: "F", ctrlKey: true })).toBe(find);
    expect(matchShortcut([find, mark], { ...keys, key: "f", metaKey: true })).toBe(find);
    expect(matchShortcut([find, mark], { ...keys, key: "f" })).toBeUndefined();
    expect(matchShortcut([find, mark], { ...keys, key: "m" })).toBe(mark);
  });

  it("leaves Alt combinations to the browser", () => {
    expect(matchShortcut([mark], { ...keys, key: "m", altKey: true })).toBeUndefined();
  });
});

describe("decoration styles", () => {
  it("names a highlight after the reader, the plugin and the decoration", () => {
    const styles = decorationStyles(
      activate(plugin("notes", { decorations: { mark: "color: red;" } })),
      "pt-7",
    );
    expect(styles).toEqual({ "pt-7_notes_mark": "color: red;" });
    expect(decorationCss(styles)).toBe("::highlight(pt-7_notes_mark) { color: red; }");
  });

  it("keeps two plugins apart when their names run together", () => {
    const active = activate(
      plugin("a", { decorations: { "b-c": "color: red;" } }),
      plugin("a-b", { decorations: { c: "color: blue;" } }),
    );
    expect(Object.values(decorationStyles(active, "pt-1"))).toEqual(["color: red;", "color: blue;"]);
  });
});
