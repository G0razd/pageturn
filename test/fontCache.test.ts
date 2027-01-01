import { expect, it, vi } from "vitest";
import page from "../index.html?raw";
import { storeFontsOnFirstVisit } from "../src/fontCache.ts";

const STYLESHEET = "https://fonts.googleapis.com/css2?family=Inter";
const FONT = "https://fonts.gstatic.com/s/inter/v20/latin.woff2";

function visit(controller: ServiceWorker | null) {
  const serviceWorker = Object.assign(new EventTarget(), { controller });
  const addresses = [STYLESHEET, "https://books.test/assets/main.js", STYLESHEET];
  const load = vi.fn(async (face: string) => {
    if (face === "italic 400 17px Literata") throw new Error("offline");
    if (face === "400 17px Inter") addresses.push(FONT);
  });
  const request = vi.fn(async () => undefined);
  const source = { text: () => "Příliš", load, loadedAddresses: () => addresses, request };
  storeFontsOnFirstVisit(serviceWorker as unknown as ServiceWorkerContainer, source);
  const takeOver = async () => {
    serviceWorker.dispatchEvent(new Event("controllerchange"));
    await new Promise((resolve) => setTimeout(resolve));
  };
  return { load, request, takeOver };
}

it("asks for the fonts again once the first service worker takes over", async () => {
  const { load, request, takeOver } = visit(null);
  expect(load).not.toHaveBeenCalled();
  await takeOver();
  await takeOver();
  expect(load.mock.calls).toEqual([
    ["400 17px Inter", "Příliš"],
    ["400 17px Literata", "Příliš"],
    ["italic 400 17px Literata", "Příliš"],
  ]);
  expect(request.mock.calls.map(([address]: unknown[]) => address)).toEqual([STYLESHEET, FONT]);
});

it("leaves a later visit alone", async () => {
  const { load, request, takeOver } = visit({} as ServiceWorker);
  await takeOver();
  expect(load).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});

it("does nothing in a browser without service workers", () => {
  expect(() => storeFontsOnFirstVisit(undefined)).not.toThrow();
});

it("links the fonts so that the service worker can read and store them", () => {
  const fontLinks = page.match(/<link[^>]*https:[/][/]fonts[^>]*>/g)!;
  expect(fontLinks).toHaveLength(3);
  expect(fontLinks.every((link) => /\scrossorigin\b/.test(link))).toBe(true);
});
