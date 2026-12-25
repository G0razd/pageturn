// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as store from "../src/library/store.ts";
import type { LibraryEntry } from "../src/library/store.ts";
import { useRemovedBooks, type RemovedBooks } from "../src/library/useRemovedBooks.ts";

vi.mock("../src/library/store.ts", () => ({
  markRemoved: vi.fn(async () => undefined),
  restoreBook: vi.fn(async () => undefined),
  purgeRemoved: vi.fn(async () => undefined),
  purgeExpired: vi.fn(async () => undefined),
}));

const book = (id: string) => ({ id, title: id }) as LibraryEntry;

let root: Root;
let books: RemovedBooks;
const onChange = vi.fn();

function Probe() {
  books = useRemovedBooks(onChange);
  return null;
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const remove = (id: string) => act(async () => books.remove(book(id)));
const removedIds = () => books.removed.map((entry) => entry.id);
const purged = () => vi.mocked(store.purgeRemoved).mock.calls;

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  vi.clearAllMocks();
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe />));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("keeps a removed book for eight seconds, then deletes it", async () => {
  await remove("alice");
  expect(vi.mocked(store.markRemoved).mock.calls[0]?.[0]).toBe("alice");
  expect(onChange).toHaveBeenCalledTimes(1);
  await wait(7900);
  expect(removedIds()).toEqual(["alice"]);
  expect(purged()).toEqual([]);
  await wait(200);
  expect(removedIds()).toEqual([]);
  expect(purged()).toEqual([[["alice"]]]);
});

it("brings a book back and does not delete it later", async () => {
  await remove("alice");
  await act(async () => books.restore(book("alice")));
  expect(vi.mocked(store.restoreBook).mock.calls).toEqual([["alice"]]);
  expect(removedIds()).toEqual([]);
  expect(onChange).toHaveBeenCalledTimes(2);
  await wait(20000);
  expect(purged()).toEqual([]);
});

it("gives every removed book its own eight seconds", async () => {
  await remove("alice");
  await wait(5000);
  await remove("emma");
  expect(removedIds()).toEqual(["alice", "emma"]);
  await wait(4000);
  expect(removedIds()).toEqual(["emma"]);
  expect(purged()).toEqual([[["alice"]]]);
});

it("sweeps up what a closed page left behind, at the start and once more later", async () => {
  expect(store.purgeExpired).toHaveBeenCalledTimes(1);
  await wait(8000);
  expect(store.purgeExpired).toHaveBeenCalledTimes(2);
});
