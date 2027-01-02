// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "../src/App.tsx";
import type { Book } from "../src/book/types.ts";
import { onLaunch } from "../src/pwa.ts";
import type { Reader } from "../src/reader/Reader.tsx";
import { deleteBook } from "../src/library/store.ts";
import { prepareBlobs } from "./blobs.ts";
import { databases, emptyDatabases, fileWrites, fullDatabases } from "./memoryIdb.ts";
import { flushEvents, until } from "./until.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);
vi.mock("../src/book/open.ts", async (original) => ({
  ...(await original<typeof import("../src/book/open.ts")>()),
  openBook: async () =>
    ({
      kind: "paged",
      title: "Alice",
      author: "",
      format: "epub",
      destroy: () => undefined,
    }) as unknown as Book,
}));
vi.mock("../src/pwa.ts", () => ({ onLaunch: vi.fn(), startedByNavigation: () => true }));
vi.mock("../src/library/HeroBook.tsx", () => ({ HeroBook: () => null }));
vi.mock("../src/library/thumbnail.ts", () => ({ thumbnail: async () => undefined }));
vi.mock("../src/reader/Reader.tsx", () => ({
  Reader: ({ initial, onProgress, problem }: ComponentProps<typeof Reader>) => (
    <div id="reader" data-unit={initial.unit}>
      <button id="read-on" onClick={() => onProgress({ unit: 50, progress: 0 }, 0.5, true)} />
      {problem && (
        <p role="alert">
          {problem.text}
          <button id="close" onClick={problem.onClose} />
        </p>
      )}
    </div>
  ),
}));

const NOT_KEPT = "Your browser could not store this book.";
const PLACE_NOT_KEPT = "Your browser could not save your place in this book.";
const MISSING = "This book is no longer in your library";

let root: Root;

const click = async (selector: string) => {
  await act(async () => document.querySelector<HTMLButtonElement>(selector)!.click());
  await flushEvents();
};
const reader = () => document.querySelector<HTMLElement>("#reader");
const notice = () => document.querySelector('[role="alert"]')?.textContent ?? null;

async function goToShelf() {
  await act(async () => {
    window.location.hash = "#/library";
  });
  await until(() => expect(document.querySelector(".pt-library")).not.toBeNull());
}

async function goToAlice(check = () => expect(reader()).not.toBeNull()) {
  await act(async () => {
    window.location.hash = "#/read/alice-epub-5";
  });
  await until(check);
}

async function openAlice() {
  await act(async () => vi.mocked(onLaunch).mock.lastCall![0](new File(["alice"], "alice.epub")));
  await until(() => expect(reader()).not.toBeNull());
}

const fillStorage = () => ["pageturn-library", "pageturn-files"].forEach((name) => fullDatabases.add(name));

beforeEach(async () => {
  prepareBlobs();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  emptyDatabases();
  window.history.replaceState(null, "", "#/library");
  document.body.innerHTML = '<div id="ui"></div>';
  root = createRoot(document.querySelector("#ui")!);
  await act(async () => root.render(<App />));
  await until(() => expect(document.querySelector(".pt-library")).not.toBeNull());
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it("opens a book of the library at its saved place when the storage is full", async () => {
  await openAlice();
  await click("#read-on");
  await goToShelf();
  fillStorage();
  await openAlice();
  expect(reader()?.dataset.unit).toBe("50");
  expect(notice()).toBeNull();
  expect(fileWrites).toEqual(["alice-epub-5"]);
});

it("says that a book which could not be stored will not be kept, until the reader closes it", async () => {
  fillStorage();
  await openAlice();
  expect(reader()?.dataset.unit).toBe("0");
  expect(notice()).toContain(NOT_KEPT);
  await click("#close");
  expect(notice()).toBeNull();
});

it("says so again when that book is opened from the browser history", async () => {
  fillStorage();
  await openAlice();
  await goToShelf();
  expect(notice()).toBeNull();
  await goToAlice();
  expect(notice()).toContain(NOT_KEPT);
});

it("says nothing about a book that was stored", async () => {
  await openAlice();
  expect(reader()).not.toBeNull();
  expect(notice()).toBeNull();
  await goToShelf();
  await goToAlice();
  expect(reader()).not.toBeNull();
  expect(notice()).toBeNull();
});

it("says once that the place in a stored book could not be saved", async () => {
  await openAlice();
  fillStorage();
  await click("#read-on");
  expect(notice()).toContain(PLACE_NOT_KEPT);
  await click("#close");
  await click("#read-on");
  expect(notice()).toBeNull();
});

it("says it again when that book is opened again from the shelf", async () => {
  await openAlice();
  await goToShelf();
  fillStorage();
  await goToAlice();
  expect(notice()).toBeNull();
  await click("#read-on");
  expect(notice()).toContain(PLACE_NOT_KEPT);
});

it("does not replace the notice about a book whose file is lost with the one about its place", async () => {
  await openAlice();
  await goToShelf();
  databases.get("pageturn-files")!.clear();
  fillStorage();
  await openAlice();
  await click("#read-on");
  expect(notice()).toContain(NOT_KEPT);
});

it("forgets the copy in memory once the book is stored", async () => {
  fillStorage();
  await openAlice();
  await goToShelf();
  fullDatabases.clear();
  await openAlice();
  expect(notice()).toBeNull();
  await goToShelf();
  await deleteBook("alice-epub-5");
  await goToAlice(() => expect(notice()).toContain(MISSING));
  expect(reader()).toBeNull();
});
