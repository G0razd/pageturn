// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PluginReader } from "../src/plugins/types.ts";
import { placeOfferPlugin } from "../src/reader/PlaceOffer.tsx";

let host: HTMLDivElement;
let root: Root;
let here = { unit: 12, progress: 0.4 };
const navigate = vi.fn();

const render = (from: "link" | "preview") => {
  const plugin = placeOfferPlugin({
    other: { unit: 3, progress: 0.25 },
    from,
  });
  const reader = { navigate, position: () => ({ location: here, fraction: 0.5 }) };
  const Notice = plugin.setup(reader as unknown as PluginReader).Notice!;
  act(() => root.render(<Notice key="book" />));
  let view = 0;
  return () => act(() => root.render(<Notice key={++view} />));
};

const button = () => host.querySelector("button")!;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  navigate.mockClear();
  here = { unit: 12, progress: 0.4 };
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(() => act(() => root.unmount()));

it("goes to the linked page in one tap and back in another", () => {
  render("link");
  expect(host.textContent).toContain("Opened where you left off.");
  expect(button().textContent).toBe("Go to the page in the link");
  expect(navigate).not.toHaveBeenCalled();
  act(() => button().click());
  expect(navigate.mock.calls).toEqual([[{ kind: "location", location: { unit: 3, progress: 0.25 } }]]);
  expect(button().textContent).toBe("Back to where I left off");
  act(() => button().click());
  expect(navigate.mock.calls[1]).toEqual([{ kind: "location", location: { unit: 12, progress: 0.4 } }]);
});

it("names the preview when the page was turned there", () => {
  render("preview");
  expect(button().textContent).toBe("Go to the page from the preview");
});

it("goes back to the page the reader left, not the one the book opened at", () => {
  render("link");
  here = { unit: 13, progress: 0.1 };
  act(() => button().click());
  here = { unit: 3, progress: 0.25 };
  act(() => button().click());
  expect(navigate.mock.calls[1]).toEqual([{ kind: "location", location: { unit: 13, progress: 0.1 } }]);
});

it("keeps the way back until it is closed, also when the view changes", () => {
  vi.useFakeTimers();
  const changeView = render("link");
  act(() => button().click());
  act(() => vi.advanceTimersByTime(60000));
  vi.useRealTimers();
  expect(button().textContent).toBe("Back to where I left off");
  changeView();
  expect(button().textContent).toBe("Back to where I left off");
  act(() => host.querySelectorAll("button")[1]!.click());
  expect(host.textContent).toBe("");
  changeView();
  expect(host.textContent).toBe("");
});
