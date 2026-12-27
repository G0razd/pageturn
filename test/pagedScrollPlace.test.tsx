// @vitest-environment jsdom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PagedBook } from "../src/book/types.ts";
import { PagedScrollView } from "../src/reader/PagedScrollView.tsx";
import type { ViewHandle, ViewPosition } from "../src/reader/view.ts";

const onPosition = vi.fn<(position: ViewPosition, byReader: boolean) => void>();
const view = createRef<ViewHandle>();
const size = { width: 416, height: 700 };
let root: Root;
let frames: FrameRequestCallback[];
let resized: (() => void)[];

const scroller = () => document.querySelector<HTMLElement>(".pt-pdf-scroll")!;
const last = () => onPosition.mock.lastCall!;
const draw = () => act(() => frames.splice(0).forEach((frame) => frame(0)));

function scrollTo(top: number) {
  scroller().scrollTop = top;
  scroller().dispatchEvent(new Event("scroll"));
  draw();
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  onPosition.mockClear();
  Object.assign(size, { width: 416, height: 700 });
  frames = [];
  resized = [];
  const define = (name: string, get: () => number) =>
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
  define("clientWidth", () => size.width);
  define("clientHeight", () => size.height);
  define("scrollHeight", () => size.width * 20);
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized.push(callback);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, options?: unknown) {
    this.scrollTop = (options as ScrollToOptions).top!;
  } as typeof HTMLElement.prototype.scrollTo;
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.body.firstElementChild!);
  const book = { kind: "paged", pageCount: 12, pageAspect: () => 1 } as unknown as PagedBook;
  await act(async () =>
    root.render(
      <PagedScrollView
        book={book}
        columnWidth={2000}
        light
        initial={{ unit: 5, progress: 0 }}
        decorations={{} as never}
        onPosition={onPosition}
        ref={view}
      />,
    ),
  );
  draw();
});

afterEach(() => {
  act(() => root.unmount());
  for (const name of ["clientWidth", "clientHeight", "scrollHeight", "scrollTo"])
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("does not take the opening or a new window size for the reader", () => {
  expect(scroller().scrollTop).toBe(2080);
  expect(last()).toMatchObject([{ location: { unit: 5 } }, false]);
  Object.assign(size, { width: 316, height: 500 });
  act(() => {
    resized.forEach((callback) => callback());
    vi.advanceTimersByTime(300);
  });
  draw();
  expect(scroller().scrollTop).toBe(1580);
  expect(last()).toMatchObject([{ location: { unit: 5 } }, false]);
});

it("reports a scroll and a jump of the reader", () => {
  scroller().dispatchEvent(new Event("pointerdown", { bubbles: true }));
  scrollTo(2912);
  expect(last()).toMatchObject([{ location: { unit: 7 } }, true]);
  act(() => view.current!.navigate({ kind: "location", location: { unit: 2, progress: 0 } }));
  scrollTo(832);
  expect(last()).toMatchObject([{ location: { unit: 2 } }, true]);
});
