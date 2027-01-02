// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../src/i18n/I18nProvider.tsx";
import { activatePlugins } from "../src/plugins/registry.ts";
import { SelectionBar } from "../src/plugins/SelectionBar.tsx";
import type { PluginReader, SelectionAction, TextSelection } from "../src/plugins/types.ts";

let root: Root;
let reader: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Range.prototype.getBoundingClientRect = () => new DOMRect(10, 10, 50, 20);
  document.body.innerHTML = `<div id="reader"><article class="pt-scroll-article">
    <section class="pt-scroll-chapter" data-unit="3"><p>Mock <em>Turtle</em></p></section><section
    class="pt-scroll-chapter" data-unit="4"><p>Lobster</p></section></article></div><div id="ui"></div>`;
  reader = document.querySelector<HTMLElement>("#reader")!;
  root = createRoot(document.querySelector("#ui")!);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function show(selectionActions: SelectionAction[]) {
  const active = activatePlugins(
    [{ id: "notes", setup: () => ({ selectionActions }) }],
    () => ({ t: (key: string) => key }) as PluginReader,
  );
  act(() =>
    root.render(
      <I18nProvider>
        <SelectionBar plugins={active} reader={{ current: reader }} />
      </I18nProvider>,
    ),
  );
}

const point = (type: string) =>
  act(() => {
    reader.dispatchEvent(new MouseEvent(type, { bubbles: true }));
  });

const wait = () => act(() => void vi.advanceTimersByTime(300));

function select(from: string, to: string) {
  const range = document.createRange();
  range.setStart(document.querySelector(from)!.firstChild!, 0);
  const end = document.querySelector(to)!.firstChild!;
  range.setEnd(end, end.nodeValue!.length);
  act(() => {
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    vi.advanceTimersByTime(300);
  });
}

const buttons = () =>
  Array.from(document.querySelectorAll(".pt-selection-bar button"), (button) => button.textContent);

const press = (key: string) =>
  act(() => {
    reader.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });

it("offers Copy when no plugin has an action", () => {
  show([]);
  select("em", "em");
  expect(buttons()).toEqual(["Copy"]);
});

it("runs an action by its key before the reader sees the key", () => {
  const run = vi.fn<(selection: TextSelection) => void>();
  const readerKey = vi.fn();
  window.addEventListener("keydown", readerKey);
  show([{ id: "mark", label: "Mark", shortcut: "F", run }]);
  select("em", "em");
  expect(buttons()).toEqual(["Mark", "Copy"]);
  press("f");
  expect(run.mock.calls).toEqual([[{ text: "Turtle", span: { unit: 3, start: 5, end: 11 } }]]);
  expect(readerKey).not.toHaveBeenCalled();
  press("f");
  expect(readerKey).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledTimes(1);
  window.removeEventListener("keydown", readerKey);
});

it("gives no span for a selection over two chapters, and leaves the key of an unavailable action", () => {
  const run = vi.fn();
  const readerKey = vi.fn();
  window.addEventListener("keydown", readerKey);
  show([{ id: "mark", label: "Mark", shortcut: "h", isAvailable: ({ span }) => span !== undefined, run }]);
  select("em", '[data-unit="4"] p');
  expect(document.querySelector<HTMLButtonElement>(".pt-selection-bar button")!.disabled).toBe(true);
  press("h");
  expect(run).not.toHaveBeenCalled();
  expect(readerKey).toHaveBeenCalledTimes(1);
  window.removeEventListener("keydown", readerKey);
});

it("shows the bar after a long press that the browser ends with pointercancel", () => {
  show([]);
  point("pointerdown");
  select("em", "em");
  expect(buttons()).toEqual([]);
  point("pointercancel");
  wait();
  expect(buttons()).toEqual(["Copy"]);
});

it("stays hidden while a finger or the mouse is selecting", () => {
  show([]);
  point("pointerdown");
  select("em", "em");
  select("em", '[data-unit="4"] p');
  expect(buttons()).toEqual([]);
  point("pointerup");
  wait();
  expect(buttons()).toEqual(["Copy"]);
});

it("stays hidden when the cancelled press was the start of a scroll", () => {
  show([]);
  select("em", "em");
  point("pointerdown");
  point("pointercancel");
  act(() => void window.dispatchEvent(new Event("scroll")));
  wait();
  expect(buttons()).toEqual([]);
});

const pressCopy = () =>
  act(async () =>
    document.querySelector<HTMLButtonElement>('[aria-label="Copy the selected text"]')!.click(),
  );

function refuseClipboard(textareaCopies: boolean) {
  vi.stubGlobal("navigator", {
    language: "en",
    clipboard: { writeText: () => Promise.reject(new Error("NotAllowedError")) },
  });
  const copied: string[] = [];
  document.execCommand = () => {
    copied.push(document.querySelector("textarea")!.value);
    getSelection()!.removeAllRanges();
    return textareaCopies;
  };
  return copied;
}

it("copies another way when the browser refuses the clipboard", async () => {
  const copied = refuseClipboard(true);
  show([]);
  select("em", "em");
  await pressCopy();
  expect(copied).toEqual(["Turtle"]);
  expect(document.querySelector('[role="alert"]')).toBeNull();
});

it("says so when nothing could be copied, and keeps the text selected", async () => {
  refuseClipboard(false);
  show([]);
  select("em", "em");
  await pressCopy();
  expect(document.querySelector('[role="alert"]')!.textContent).toContain("Your browser blocked the copy.");
  expect(getSelection()!.toString()).toBe("Turtle");
});
