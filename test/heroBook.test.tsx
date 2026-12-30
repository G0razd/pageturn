// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HeroBook } from "../src/library/HeroBook.tsx";

vi.mock("../src/perf/device.ts", () => ({ deviceSignals: () => ({ cores: 8, memoryGb: 8 }) }));
vi.mock("../src/library/HeroLiveBook.tsx", () => ({ HeroLiveBook: () => <p>live book</p> }));

let root: Root;
const download = vi.fn(async () => new Response("book"));

const nextButton = () => document.querySelector<HTMLButtonElement>('[aria-label="Next page"]')!;
const cover = () => document.querySelector(".pt-hero-book")!;

function pointerEnters(pointerType: string) {
  const event = new MouseEvent("pointerover", { bubbles: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  cover().dispatchEvent(event);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  vi.stubGlobal("fetch", download);
  document.body.innerHTML = '<div id="ui"></div>';
  root = createRoot(document.querySelector("#ui")!);
  await act(async () => root.render(<HeroBook onOpen={() => undefined} />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  download.mockClear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("downloads nothing while the visitor only looks at the page", async () => {
  await act(async () => vi.advanceTimersByTime(60_000));
  expect(download).not.toHaveBeenCalled();
});

it("downloads the sample once when the visitor asks for the next page", async () => {
  await act(async () => nextButton().click());
  await act(async () => nextButton().click());
  expect(download.mock.calls).toEqual([["/samples/alice-in-wonderland.azw3"]]);
  expect(document.body.textContent).toContain("live book");
});

it("keeps the page buttons after a failed download and tries again on the next press", async () => {
  download.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await act(async () => nextButton().click());
  expect(nextButton().getAttribute("aria-busy")).toBe("false");
  await act(async () => nextButton().click());
  expect(download).toHaveBeenCalledTimes(2);
  expect(document.body.textContent).toContain("live book");
});

it("gets the book ready when a mouse reaches it, not when a finger scrolls over it", async () => {
  await act(async () => pointerEnters("touch"));
  expect(download).not.toHaveBeenCalled();
  await act(async () => pointerEnters("mouse"));
  expect(download).toHaveBeenCalledTimes(1);
});
