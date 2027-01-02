// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "../src/App.tsx";
import { openBook } from "../src/book/open.ts";
import type { AskPassword, Book } from "../src/book/types.ts";
import { saveBook } from "../src/library/store.ts";
import { thumbnail } from "../src/library/thumbnail.ts";
import { onLaunch } from "../src/pwa.ts";
import type { Reader } from "../src/reader/Reader.tsx";
import { fetchBook, type FetchedBook } from "../src/remote/fetchBook.ts";
import { mobiFile } from "./mobiFile.ts";
import { flushEvents, until } from "./until.ts";

vi.mock("../src/book/open.ts", async (original) => ({
  ...(await original<typeof import("../src/book/open.ts")>()),
  detectFormat: async () => "pdf",
  openBook: vi.fn(),
}));
vi.mock("../src/remote/fetchBook.ts", () => ({ fetchBook: vi.fn() }));
vi.mock("../src/pwa.ts", () => ({ onLaunch: vi.fn(), startedByNavigation: () => true }));
vi.mock("../src/library/start.ts", async (original) => ({
  ...(await original<typeof import("../src/library/start.ts")>()),
  splashRemaining: () => 0,
}));
vi.mock("../src/library/HeroBook.tsx", () => ({ HeroBook: () => null }));
vi.mock("../src/library/thumbnail.ts", () => ({ thumbnail: vi.fn(async () => undefined) }));
vi.mock("../src/library/store.ts", async (original) => ({
  ...(await original<typeof import("../src/library/store.ts")>()),
  listBooks: async () => [],
  purgeExpired: async () => undefined,
  getEntry: async () => undefined,
  loadFile: async (id: string) => (id === "shelf" ? new Blob(["x"]) : undefined),
  saveBook: vi.fn(async (_file: Blob, name: string) => ({
    entry: { id: name, location: { unit: 0, progress: 0 } },
    kept: true,
  })),
}));
vi.mock("../src/reader/Reader.tsx", () => ({
  Reader: ({ bookId, initial, onProgress }: ComponentProps<typeof Reader>) => (
    <button
      id="reader"
      data-unit={initial.unit}
      onClick={() => onProgress({ unit: 50, progress: 0 }, 0.5, true)}
    >
      {bookId}
    </button>
  ),
}));

let root: Root;
let downloads: { url: string; signal: AbortSignal; finish(name: string): Promise<void> }[];

const shown = () => document.querySelector("#reader")?.textContent ?? null;
const page = () => document.body.textContent ?? "";
const press = (label: string) =>
  act(async () =>
    [...document.querySelectorAll("button")].find((button) => button.textContent === label)!.click(),
  );

function type(selector: string, value: string) {
  const field = document.querySelector<HTMLInputElement>(selector)!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
  return act(async () => field.dispatchEvent(new Event("input", { bubbles: true })));
}

const launchFile = (name: string) =>
  act(async () => vi.mocked(onLaunch).mock.lastCall![0](new File(["x"], name)));

async function openLink(url: string) {
  await type('input[type="url"]', url);
  await press("Open");
}

const book = () => ({ kind: "paged", title: "", destroy: vi.fn() }) as unknown as Book;

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  downloads = [];
  vi.mocked(saveBook).mockClear();
  vi.mocked(thumbnail).mockClear();
  vi.mocked(openBook)
    .mockReset()
    .mockImplementation(async () => book());
  vi.mocked(fetchBook).mockImplementation(
    (url, _onProgress, _proxy, signal) =>
      new Promise<FetchedBook>((resolve) => {
        const finish = (name: string) => act(async () => resolve({ blob: new Blob(["x"]), name }));
        downloads.push({ url, signal: signal!, finish });
      }),
  );
  window.location.hash = "#/home";
  document.body.innerHTML = '<div id="ui"></div>';
  root = createRoot(document.querySelector("#ui")!);
  await act(async () => root.render(<App />));
  await until(() => expect(document.querySelector('input[type="url"]')).not.toBeNull());
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it("cancels a download, ignores its late answer and opens the next one", async () => {
  await openLink("https://example.com/slow.epub");
  expect(page()).toContain("Downloading…");
  await press("Cancel");
  expect(page()).not.toContain("Downloading…");
  expect(document.querySelector('input[type="url"]')).not.toBeNull();
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(downloads[0]!.signal.aborted).toBe(true);

  await openLink("https://example.com/next.epub");
  await downloads[0]!.finish("slow.epub");
  await flushEvents();
  expect(openBook).not.toHaveBeenCalled();
  expect(page()).toContain("Downloading…");

  await downloads[1]!.finish("next.epub");
  await until(() => expect(shown()).toBe("next.epub"));
});

it("stops the download when the reader goes back in the browser", async () => {
  await openLink("https://example.com/slow.epub");
  await act(async () => {
    window.location.hash = "#/library";
  });
  await until(() => expect(page()).not.toContain("Downloading…"));
  expect(document.querySelector('[role="alert"]')).toBeNull();
  await downloads[0]!.finish("slow.epub");
  await flushEvents();
  expect(shown()).toBeNull();
  expect(openBook).not.toHaveBeenCalled();
});

it("closes a book that was still being opened when the reader cancelled", async () => {
  let opened!: (book: Book) => void;
  vi.mocked(openBook).mockImplementation(() => new Promise((resolve) => (opened = resolve)));
  await openLink("https://example.com/big.pdf");
  await downloads[0]!.finish("big.pdf");
  expect(page()).toContain("Opening “big.pdf”…");
  await press("Cancel");
  const late = book();
  await act(async () => opened(late));
  await until(() => expect(late.destroy).toHaveBeenCalledTimes(1));
  expect(saveBook).not.toHaveBeenCalled();
  expect(shown()).toBeNull();
});

const lockedBook = async (_file: Blob, _name: string, ask?: AskPassword) => {
  for (let wrong = false; (await ask!(wrong)) !== "lantern";) wrong = true;
  return book();
};

it("asks for the password of a book, again after a wrong one, and opens it", async () => {
  vi.mocked(openBook).mockImplementation(lockedBook);
  await openLink("https://example.com/locked.pdf");
  await downloads[0]!.finish("locked.pdf");
  expect(page()).toContain("This PDF needs a password");
  expect(page()).not.toContain("did not open with that password");
  await type('input[type="password"]', "Lantern");
  await press("Open");
  expect(page()).toContain("did not open with that password");
  await type('input[type="password"]', "lantern");
  await press("Open");
  await until(() => expect(shown()).toBe("locked.pdf"));
  expect(thumbnail).not.toHaveBeenCalled();
});

it("leaves the password question without an error", async () => {
  vi.mocked(openBook).mockImplementation(lockedBook);
  await openLink("https://example.com/locked.pdf");
  await downloads[0]!.finish("locked.pdf");
  await press("Cancel");
  await until(() => expect(document.querySelector('input[type="url"]')).not.toBeNull());
  expect(document.querySelector('input[type="password"]')).toBeNull();
  expect(document.querySelector('[role="alert"]')).toBeNull();
});

it("asks again for a protected book from the shelf, and leaving goes to the library", async () => {
  vi.mocked(openBook).mockImplementation(lockedBook);
  await act(async () => {
    window.location.hash = "#/read/shelf";
  });
  await until(() => expect(page()).toContain("This PDF needs a password"));
  await press("Cancel");
  await until(() => expect(window.location.hash).toBe("#/library"));
  expect(document.querySelector('input[type="password"]')).toBeNull();
  expect(document.querySelector('[role="alert"]')).toBeNull();
});

it("asks for the password in the converter and lets the reader stop there", async () => {
  vi.mocked(openBook).mockImplementation(lockedBook);
  await act(async () => {
    window.location.hash = "#/convert?to=txt";
  });
  await until(() => expect(document.querySelector(".pt-convert-main")).not.toBeNull());
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [new File(["%PDF-1.4"], "locked.pdf")] });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  await until(() => expect(page()).toContain("locked.pdf"));
  await press(" Convert");
  await until(() => expect(page()).toContain("This PDF needs a password"));
  await press("Cancel");
  expect(document.querySelector('input[type="password"]')).toBeNull();
  expect(page()).toContain("Cancelled.");
});

it("returns to the page being read when another file is cancelled", async () => {
  await launchFile("first.epub");
  await until(() => expect(shown()).toBe("first.epub"));
  await until(() => expect(thumbnail).toHaveBeenCalledTimes(1));
  await act(async () => document.querySelector<HTMLButtonElement>("#reader")!.click());
  vi.mocked(openBook).mockImplementation(lockedBook);
  await launchFile("locked.pdf");
  expect(page()).toContain("This PDF needs a password");
  await press("Cancel");
  await until(() => expect(shown()).toBe("first.epub"));
  expect(document.querySelector<HTMLElement>("#reader")!.dataset.unit).toBe("50");
});

it("drops a shelf book that still asks when another file arrives", async () => {
  vi.mocked(openBook).mockImplementation(lockedBook);
  await act(async () => {
    window.location.hash = "#/read/shelf";
  });
  await until(() => expect(page()).toContain("This PDF needs a password"));
  vi.mocked(openBook).mockImplementation(() => new Promise(() => undefined));
  await launchFile("second.epub");
  expect(document.querySelector('input[type="password"]')).toBeNull();
  expect(page()).toContain("Opening “second.epub”…");
  await press("Cancel");
  await until(() => expect(window.location.hash).toBe("#/library"));
  expect(page()).not.toContain("Opening");
});

it("says that a protected book cannot be opened and keeps it off the shelf", async () => {
  const real = await vi.importActual<typeof import("../src/book/open.ts")>("../src/book/open.ts");
  vi.mocked(openBook).mockImplementation(real.openBook);
  await act(async () => vi.mocked(onLaunch).mock.lastCall![0](mobiFile(2)));
  await until(() => expect(page()).toContain("This book is copy-protected (DRM)"));
  expect(document.querySelector('[role="alert"]')).not.toBeNull();
  expect(saveBook).not.toHaveBeenCalled();
  expect(shown()).toBeNull();
});
