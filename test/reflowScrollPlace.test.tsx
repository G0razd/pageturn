// @vitest-environment jsdom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReflowBook } from "../src/book/types.ts";
import { ReflowScrollView } from "../src/reader/ReflowScrollView.tsx";
import type { ViewHandle, ViewPosition } from "../src/reader/view.ts";

const PICTURE = '<div style="width: 300px; font-size: 17px"><img style="float: left; width: 200px"></div>';
const heights = [2400, 2400, 8000, 2400];
const onPosition = vi.fn<(position: ViewPosition, byReader: boolean) => void>();
const view = createRef<ViewHandle>();
let root: Root;
let frames: FrameRequestCallback[];
let resize: (width: number) => void;

const unitOf = (element: HTMLElement) => Number(element.dataset.unit);
const topOf = (unit: number) => heights.slice(0, unit).reduce((sum, height) => sum + height, 0);
const scroller = () => document.querySelector<HTMLElement>(".pt-text-scroll")!;
const last = () => onPosition.mock.lastCall!;

function scrollTo(top: number) {
  scroller().scrollTop = top;
  scroller().dispatchEvent(new Event("scroll"));
  frames.splice(0).forEach((frame) => frame(0));
}

function define(name: string, get: (this: HTMLElement) => number) {
  Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  heights.splice(0, 4, 2400, 2400, 8000, 2400);
  onPosition.mockClear();
  frames = [];
  define("offsetHeight", function () {
    return heights[unitOf(this)] ?? 0;
  });
  define("offsetTop", function () {
    return topOf(unitOf(this));
  });
  define("scrollHeight", () => topOf(4));
  define("clientHeight", () => 700);
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const observers: ((width: number) => void)[] = [];
  resize = (width) => observers.forEach((observer) => observer(width));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: (entries: unknown[]) => void) {
        observers.push((width) => this.on && callback([{ contentRect: { width } }]));
      }
      on = false;
      observe() {
        this.on = true;
      }
      disconnect() {
        this.on = false;
      }
    },
  );
  document.elementsFromPoint = () => [];
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.body.firstElementChild!);
  const book = {
    kind: "reflow",
    language: "en",
    chapters: heights.map(() => ({ html: PICTURE })),
  } as unknown as ReflowBook;
  act(() =>
    root.render(
      <ReflowScrollView
        book={book}
        typography="a"
        initial={{ unit: 2, progress: 0.5 }}
        decorations={{} as never}
        onPosition={onPosition}
        ref={view}
      />,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  for (const name of ["offsetHeight", "offsetTop", "scrollHeight", "clientHeight"])
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("reports the place it was opened at, not the one it measures", () => {
  expect(scroller().scrollTop).toBe(8728);
  expect(last()).toEqual([{ location: { unit: 2, progress: 0.5 }, fraction: expect.any(Number) }, false]);
});

it("keeps that place when a drawn chapter moves the text", () => {
  vi.advanceTimersByTime(2500);
  heights[2] = 2400;
  scrollTo(8753);
  expect(last()[0].location).toEqual({ unit: 2, progress: 0.5 });
  expect(last()[1]).toBe(false);
});

it("keeps the place of the reader when the window gets another width", () => {
  scrollTo(5128);
  expect(last()).toMatchObject([{ location: { unit: 2, progress: 0.05 } }, true]);
  vi.advanceTimersByTime(500);
  resize(390);
  heights[1] = 3000;
  resize(700);
  scrollTo(scroller().scrollTop);
  expect(scroller().scrollTop).toBe(5728);
  expect(last()).toMatchObject([{ location: { unit: 2, progress: 0.05 } }, false]);
});

it("gives a wide picture its own line on opening, and its place back in a wider window", () => {
  const picture = scroller().querySelector("img")!;
  expect(picture.style.marginLeft).toBe("calc(50% - 100px)");
  picture.parentElement!.style.width = "800px";
  resize(390);
  resize(700);
  expect(picture.getAttribute("style")).toBe("float: left; width: 200px");
});

it("measures again when the chapter the reader jumped into was drawn", () => {
  scrollTo(13528);
  expect(last()).toMatchObject([{ location: { unit: 3, progress: 1 / 3 } }, true]);
  heights[3] = 8000;
  vi.advanceTimersByTime(120);
  expect(last()).toMatchObject([{ location: { unit: 3, progress: 0.1 } }, true]);
});

it("reports a scroll of the reader and a jump to a given place", () => {
  scrollTo(5928);
  expect(last()).toMatchObject([{ location: { unit: 2, progress: 0.15 } }, true]);
  view.current!.navigate({ kind: "location", location: { unit: 1, progress: 0.333 } });
  scrollTo(scroller().scrollTop);
  expect(last()).toMatchObject([{ location: { unit: 1, progress: 0.333 } }, true]);
});
