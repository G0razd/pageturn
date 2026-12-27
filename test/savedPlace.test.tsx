// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Book, Location } from "../src/book/types.ts";
import { placeKeeper } from "../src/library/placeKeeper.ts";
import { getEntry, saveBook, saveProgress } from "../src/library/store.ts";
import { useSavedPlace } from "../src/reader/useSavedPlace.ts";
import type { ViewHandle, ViewPosition } from "../src/reader/view.ts";
import { prepareBlobs } from "./blobs.ts";
import { emptyDatabases } from "./memoryIdb.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);

const ID = "alice-epub-5";
const START = { unit: 10, progress: 0 };

let roots: Root[];
const stored = async () => (await getEntry(ID))?.location;
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function openTab() {
  let report: (position: ViewPosition, byReader: boolean) => void;
  const places = placeKeeper(ID, START, () => undefined);
  const navigate = vi.fn<ViewHandle["navigate"]>();
  const view = { current: { navigate } as unknown as ViewHandle };
  function Tab() {
    report = useSavedPlace({
      view,
      initial: START,
      onProgress: places.save,
      newerPlace: places.newer,
    }).report;
    return null;
  }
  const root = createRoot(document.createElement("div"));
  roots.push(root);
  act(() => root.render(<Tab />));
  const move = (byReader: boolean) => (location: Location) =>
    report({ location, fraction: location.unit / 300 }, byReader);
  return { root, navigate, read: move(true), layOut: move(false) };
}

beforeEach(async () => {
  prepareBlobs();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  roots = [];
  emptyDatabases();
  const book = { title: "Alice", author: "", format: "epub" } as Book;
  await saveBook(new Blob(["alice"]), "alice.epub", book);
  await saveProgress(ID, START, 0.03);
  vi.useFakeTimers();
});

afterEach(() => {
  act(() => roots.forEach((root) => root.unmount()));
  vi.useRealTimers();
});

it("saves the opened place and the moves of the reader, never those of a layout", async () => {
  const tab = openTab();
  tab.layOut({ unit: 10, progress: 0.5 });
  await pass(600);
  expect(await stored()).toEqual({ unit: 10, progress: 0.5 });
  tab.layOut({ unit: 12, progress: 0 });
  await pass(600);
  expect(await stored()).toEqual({ unit: 10, progress: 0.5 });
  tab.read({ unit: 13, progress: 0 });
  await pass(600);
  expect(await stored()).toEqual({ unit: 13, progress: 0 });
});

it.each([
  ["comes back to the front", () => document.dispatchEvent(new Event("visibilitychange"))],
  ["gets the focus", () => window.dispatchEvent(new Event("focus"))],
])("goes to the newer place of another tab when it %s", async (_when, comeBack) => {
  const [old, recent] = [openTab(), openTab()];
  recent.read({ unit: 200, progress: 0.5 });
  await pass(600);
  old.read({ unit: 11, progress: 0 });
  comeBack();
  await pass(0);
  expect(old.navigate.mock.calls).toEqual([[{ kind: "location", location: { unit: 200, progress: 0.5 } }]]);
  expect(recent.navigate).not.toHaveBeenCalled();
  await pass(5000);
  expect(await stored()).toEqual({ unit: 200, progress: 0.5 });
  old.read({ unit: 201, progress: 0 });
  await pass(600);
  expect(await stored()).toEqual({ unit: 201, progress: 0 });
});

it("goes to the newer place when an old tab that never lost the focus turns a page", async () => {
  const [old, recent] = [openTab(), openTab()];
  recent.read({ unit: 200, progress: 0.5 });
  await pass(600);
  old.read({ unit: 11, progress: 0 });
  await pass(600);
  expect(old.navigate).toHaveBeenCalledTimes(1);
  expect(await stored()).toEqual({ unit: 200, progress: 0.5 });
});

it("does not write an old place when the old tab is closed", async () => {
  const [old, recent] = [openTab(), openTab()];
  recent.read({ unit: 200, progress: 0.5 });
  await pass(600);
  old.read({ unit: 11, progress: 0 });
  act(() => old.root.unmount());
  roots = roots.slice(1);
  await pass(600);
  expect(await stored()).toEqual({ unit: 200, progress: 0.5 });
});
