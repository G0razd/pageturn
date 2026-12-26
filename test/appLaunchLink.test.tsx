// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { App } from "../src/App.tsx";

vi.hoisted(() => window.history.replaceState(null, "", "/?url=https%3A%2F%2Fexample.com%2Fslow.epub"));
vi.mock("../src/remote/fetchBook.ts", () => ({ fetchBook: () => new Promise(() => undefined) }));
vi.mock("../src/library/HeroBook.tsx", () => ({ HeroBook: () => null }));
vi.mock("../src/library/store.ts", async (original) => ({
  ...(await original<typeof import("../src/library/store.ts")>()),
  listBooks: async () => [],
  purgeExpired: async () => undefined,
}));

it("leaves a shared link for the library, so a reload does not download it again", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  const ui = document.createElement("div");
  const root = createRoot(ui);
  await act(async () => root.render(<App />));
  expect(ui.textContent).toContain("Downloading…");
  await act(async () => ui.querySelector("button")!.click());
  expect(ui.textContent).not.toContain("Downloading…");
  expect(window.location.search).toBe("");
  expect(window.location.hash).toBe("#/library");
  expect(ui.querySelector(".pt-library")).not.toBeNull();
  expect(ui.textContent).not.toContain("Read MOBI, EPUB");
  act(() => root.unmount());
});
