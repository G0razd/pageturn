// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PluginReader } from "../src/plugins/types.ts";
import { placeOfferPlugin } from "../src/reader/PlaceOffer.tsx";

let host: HTMLDivElement;
let root: Root;
const navigate = vi.fn();

const render = (from: "link" | "preview") => {
  const plugin = placeOfferPlugin({
    saved: { unit: 12, progress: 0.4 },
    other: { unit: 3, progress: 0.25 },
    from,
  });
  const Notice = plugin.setup({ navigate } as unknown as PluginReader).Notice!;
  act(() => root.render(<Notice />));
};

const button = () => host.querySelector("button")!;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  navigate.mockClear();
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
