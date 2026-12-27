// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Library } from "../src/library/Library.tsx";
import type { LibraryEntry } from "../src/library/store.ts";

vi.mock("../src/library/HeroBook.tsx", () => ({ HeroBook: () => null }));

const PHONE = "tap Share, then Add to Home Screen";
const EMPTY_START = "starts with its own empty library";
const MAC = "Keep the files of your books";

const IPHONE_SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";

const alice: LibraryEntry = {
  id: "alice",
  name: "alice.epub",
  title: "Alice",
  author: "Carroll",
  format: "epub",
  size: 5,
  addedAt: 1,
  openedAt: 1,
};

const ignore = () => undefined;

let root: Root;
let installed: boolean;

const page = () => document.body.textContent ?? "";

function browser(userAgent: string, maxTouchPoints: number) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
  Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: maxTouchPoints });
}

async function show(props: Partial<ComponentProps<typeof Library>> = {}) {
  document.body.innerHTML = '<div id="ui"></div>';
  root = createRoot(document.querySelector("#ui")!);
  await act(async () =>
    root.render(
      <Library
        view="library"
        books={[alice]}
        loaded
        error={null}
        installable={false}
        onOpenFile={ignore}
        onOpenUrl={ignore}
        onOpenFree={ignore}
        onOpenEntry={ignore}
        removed={[]}
        onRemove={ignore}
        onRestore={ignore}
        onHoldRemoved={ignore}
        onSample={ignore}
        onInstall={ignore}
        {...props}
      />,
    ),
  );
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  installed = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: installed && query === "(display-mode: standalone)",
    addEventListener: ignore,
    removeEventListener: ignore,
  }));
  browser(IPHONE_SAFARI, 5);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("tells a reader in Safari on a phone to add Pageturn to the Home Screen", async () => {
  await show();
  expect(page()).toContain(PHONE);
  expect(page()).toContain(EMPTY_START);
});

it("tells a reader in Safari on a Mac to keep the book files", async () => {
  browser(MAC_SAFARI, 0);
  await show();
  expect(page()).toContain(MAC);
  expect(page()).not.toContain(PHONE);
});

it("stays closed once it is closed", async () => {
  await show();
  await act(async () => document.querySelector<HTMLButtonElement>(".pt-safari-notice button")!.click());
  expect(page()).not.toContain(PHONE);
  act(() => root.unmount());
  await show();
  expect(page()).not.toContain(PHONE);
});

it("waits for the first book", async () => {
  await show({ books: [] });
  expect(page()).not.toContain(PHONE);
});

it("is not shown in the installed app", async () => {
  installed = true;
  await show();
  expect(page()).not.toContain(PHONE);
});
