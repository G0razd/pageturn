// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SearchPanel } from "../src/reader/SearchPanel.tsx";

let host: HTMLDivElement;
let root: Root;

const render = (query: string, textOf: (unit: number) => Promise<string>) =>
  act(() =>
    root.render(
      <SearchPanel
        count={3}
        textOf={textOf}
        unitLabel={(unit) => `Page ${unit + 1}`}
        query={query}
        onQuery={() => {}}
        onSelect={() => {}}
      />,
    ),
  );

const wait = () => act(() => vi.advanceTimersByTimeAsync(300));
const status = () => host.querySelector(".pt-search-status")!.textContent;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

it("ends the search when the box is cleared while pages are being read", async () => {
  const neverRead = () => new Promise<string>(() => {});
  render("cat", neverRead);
  await wait();
  expect(status()).toBe("Searching…");
  render("", neverRead);
  expect(status()).toBe("Type at least two letters. Case and accents are ignored.");
});

it("shows the hits of the other pages when one page cannot be read", async () => {
  render("cat", (unit) =>
    unit === 1 ? Promise.reject(new Error("damaged page")) : Promise.resolve("a cat"),
  );
  await wait();
  expect(status()).toBe("2 matches");
  expect([...host.querySelectorAll(".pt-hit-where")].map((where) => where.textContent)).toEqual([
    "Page 1",
    "Page 3",
  ]);
});
