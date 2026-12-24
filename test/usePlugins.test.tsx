// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReflowBook } from "../src/book/types.ts";
import type { PluginParts, PluginReader } from "../src/plugins/types.ts";
import { usePlugins, type PluginHost } from "../src/plugins/usePlugins.ts";

const bookOf = (title: string): ReflowBook => ({
  kind: "reflow",
  format: "txt",
  title,
  author: "",
  css: "",
  chapters: [],
  toc: [],
  destroy: () => undefined,
});

const host = (book: ReflowBook, extra: Partial<PluginHost> = {}): PluginHost => ({
  book,
  locale: "en",
  position: { location: { unit: 0, progress: 0 }, fraction: 0 },
  textOf: () => "",
  unitLabel: String,
  navigate: () => undefined,
  openPanel: () => undefined,
  refreshText: () => undefined,
  ...extra,
});

let root: Root;
let result: ReturnType<typeof usePlugins>;

function Probe({ setup, value }: { setup(reader: PluginReader): PluginParts; value: PluginHost }) {
  result = usePlugins([{ id: "notes", setup }], value);
  return null;
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  root = createRoot(document.createElement("div"));
});

afterEach(() => act(() => root.unmount()));

it("opens a plugin once per book, however often the reader renders", () => {
  const closed = vi.fn();
  const setup = vi.fn((reader: PluginReader) => ({ onOpen: () => () => closed(reader.book.title) }));
  const alice = bookOf("Alice");
  act(() => root.render(<Probe setup={setup} value={host(alice)} />));
  act(() => root.render(<Probe setup={setup} value={host(alice)} />));
  expect(setup).toHaveBeenCalledTimes(1);
  expect(closed).not.toHaveBeenCalled();
  act(() => root.render(<Probe setup={setup} value={host(bookOf("Emma"))} />));
  expect(setup).toHaveBeenCalledTimes(2);
  expect(closed.mock.calls).toEqual([["Alice"]]);
});

it("keeps decorations under the plugin's name until the book closes", () => {
  let reader!: PluginReader;
  const setup = (given: PluginReader) => {
    reader = given;
    return { decorations: { mark: "color: red;" } };
  };
  act(() => root.render(<Probe setup={setup} value={host(bookOf("Alice"))} />));
  act(() => reader.decorate("mark", [{ unit: 1, start: 2, end: 5 }]));
  const [[name, spans]] = Object.entries(result.decorations) as [[string, unknown]];
  expect(name).toMatch(/^pt-\d+-notes-mark$/);
  expect(spans).toEqual([{ unit: 1, start: 2, end: 5 }]);
  expect(result.decorationRules).toBe(`::highlight(${name}) { color: red; }`);
  act(() => root.render(<Probe setup={setup} value={host(bookOf("Emma"))} />));
  expect(result.decorations).toEqual({});
});

it("opens the plugin's own panel and follows the latest position", () => {
  let reader!: PluginReader;
  const openPanel = vi.fn();
  const setup = (given: PluginReader) => {
    reader = given;
    return {};
  };
  const book = bookOf("Alice");
  act(() => root.render(<Probe setup={setup} value={host(book, { openPanel })} />));
  const later = { location: { unit: 4, progress: 0.5 }, fraction: 0.7 };
  act(() => root.render(<Probe setup={setup} value={host(book, { openPanel, position: later })} />));
  reader.openPanel("list");
  reader.openPanel(null);
  expect(openPanel.mock.calls).toEqual([["notes/list"], [null]]);
  expect(reader.position()).toEqual({ location: { unit: 4, progress: 0.5 }, fraction: 0.7 });
});
