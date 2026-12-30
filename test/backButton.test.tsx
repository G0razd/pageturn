// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "../src/App.tsx";
import type { Book } from "../src/book/types.ts";
import { onLaunch } from "../src/pwa.ts";
import type { Reader } from "../src/reader/Reader.tsx";

vi.mock("../src/book/open.ts", async (original) => ({
  ...(await original<typeof import("../src/book/open.ts")>()),
  openBook: async () => ({ kind: "paged", title: "", destroy: () => undefined }) as unknown as Book,
}));
vi.mock("../src/pwa.ts", () => ({ onLaunch: vi.fn(), startedByNavigation: () => true }));
vi.mock("../src/library/start.ts", async (original) => ({
  ...(await original<typeof import("../src/library/start.ts")>()),
  splashRemaining: () => 0,
}));
vi.mock("../src/library/HeroBook.tsx", () => ({ HeroBook: () => null }));
vi.mock("../src/library/thumbnail.ts", () => ({ thumbnail: async () => undefined }));
vi.mock("../src/library/store.ts", async (original) => ({
  ...(await original<typeof import("../src/library/store.ts")>()),
  listBooks: async () =>
    ["one", "two"].map((id) => ({
      id,
      name: id,
      title: id,
      author: "",
      format: "txt",
      size: 1,
      addedAt: 1,
      openedAt: 1,
    })),
  purgeExpired: async () => undefined,
  getEntry: async () => undefined,
  loadFile: async (id: string) => (id === "deleted" ? undefined : new Blob(["x"])),
  saveBook: async (_file: Blob, name: string) => ({ entry: { id: name }, kept: true }),
}));
vi.mock("../src/reader/Reader.tsx", () => ({
  Reader: ({ bookId, onBack }: ComponentProps<typeof Reader>) => (
    <button id="arrow" onClick={onBack}>
      {bookId}
    </button>
  ),
}));

const BEFORE = "#/convert?to=txt";
const MISSING = "This book is no longer in your library";

let root: Root;

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 40)));
const shown = () => document.querySelector("#arrow")?.textContent ?? null;
const alert = () => document.querySelector('[role="alert"]')?.textContent ?? null;
const hash = () => window.location.hash;

async function mount() {
  document.body.innerHTML = '<div id="ui"></div>';
  root = createRoot(document.querySelector("#ui")!);
  await act(async () => root.render(<App />));
  await settle();
}

async function start(...entries: string[]) {
  for (const entry of entries) window.history.pushState(null, "", entry);
  await mount();
}

async function back() {
  await act(async () => window.history.back());
  await settle();
}

async function openFromShelf(title: string) {
  const books = [...document.querySelectorAll("button")];
  await act(async () => books.find((button) => button.textContent?.includes(title))!.click());
  await settle();
  expect(shown()).toBe(title);
}

async function launchFile(name: string) {
  await act(async () => vi.mocked(onLaunch).mock.lastCall![0](new File(["x"], name)));
  await settle();
  expect(shown()).toBe(name);
}

async function arrow(presses = 1) {
  const button = document.querySelector<HTMLButtonElement>("#arrow")!;
  await act(async () => {
    for (let press = 0; press < presses; press++) button.click();
  });
  await settle();
  expect(shown()).toBeNull();
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it("goes from the shelf to the page before it, not into the closed book", async () => {
  await start(BEFORE, "#/library");
  await openFromShelf("one");
  await arrow();
  expect(hash()).toBe("#/library");
  await back();
  expect(hash()).toBe(BEFORE);
});

it("does the same after two books read one after the other", async () => {
  await start(BEFORE, "#/library");
  await openFromShelf("one");
  await arrow();
  await openFromShelf("two");
  await arrow();
  expect(hash()).toBe("#/library");
  await back();
  expect(hash()).toBe(BEFORE);
});

it("still knows the shelf below the book after a reload", async () => {
  await start(BEFORE, "#/library");
  await openFromShelf("one");
  act(() => root.unmount());
  await mount();
  expect(shown()).toBe("one");
  await arrow();
  await back();
  expect(hash()).toBe(BEFORE);
});

it("turns the entry of a book opened from a link or a bookmark into the shelf", async () => {
  await start(BEFORE, "#/read/one");
  await arrow();
  expect(hash()).toBe("#/library");
  await back();
  expect(hash()).toBe(BEFORE);
});

it("goes to the shelf from a book opened on the landing page, and Back to that page", async () => {
  await start("#/home");
  await launchFile("local");
  await arrow();
  expect(hash()).toBe("#/library");
  await back();
  expect(hash()).toBe("#/home");
});

it.each(["#/library", "#/read/one"])("leaves two books opened over each other from %s", async (first) => {
  await start(BEFORE, first);
  if (first === "#/library") await openFromShelf("one");
  await launchFile("local");
  await back();
  expect(shown()).toBe("one");
  await launchFile("local");
  await arrow();
  expect(hash()).toBe("#/library");
  await back();
  expect(hash()).toBe(BEFORE);
});

it("goes back once when the arrow is pressed twice", async () => {
  await start(BEFORE, "#/library");
  await openFromShelf("one");
  const go = vi.spyOn(window.history, "go");
  await arrow(2);
  expect(go).toHaveBeenCalledTimes(1);
  go.mockRestore();
  expect(hash()).toBe("#/library");
});

it("says once that a book is deleted, and the next Back goes further back", async () => {
  await start(BEFORE, "#/library", "#/read/deleted", "#/home");
  await back();
  expect(alert()).toContain(MISSING);
  expect(hash()).toBe("#/");
  await back();
  expect(hash()).toBe("#/library");
  expect(alert()).toBeNull();
  await back();
  expect(hash()).toBe(BEFORE);
});

it("tells the update check that the reader left the book", async () => {
  await start(BEFORE, "#/library");
  await openFromShelf("one");
  const left = vi.fn();
  window.addEventListener("hashchange", left);
  await arrow();
  window.removeEventListener("hashchange", left);
  expect(left).toHaveBeenCalledTimes(1);
});
