// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PageSource } from "../src/reader/bookEngine.ts";
import { FlipBook, type FlipBookHandle } from "../src/reader/FlipBook.tsx";
import { useHeldSwipe } from "../src/reader/useHeldSwipe.ts";

const onFlip = vi.fn<(index: number, byReader: boolean) => void>();
let root: Root;
let viewport: EventTarget & { scale: number };

const layout = (startPage: number): PageSource => ({
  count: 12,
  width: 300,
  height: 400,
  spread: false,
  startPage,
  fill: () => undefined,
});

function View({ source }: { source: PageSource | null }) {
  const area = useRef<HTMLDivElement>(null);
  const flip = useRef<FlipBookHandle>(null);
  useHeldSwipe(area, source, (direction) => {
    if (direction === 1) flip.current?.next();
    else flip.current?.prev();
  });
  return (
    <main className="pt-stage">
      <div ref={area}>
        {source && <FlipBook ref={flip} source={source} turn="none" light onFlip={onFlip} />}
      </div>
    </main>
  );
}

const show = (source: PageSource | null) => act(() => root.render(<View source={source} />));
const turns = () => onFlip.mock.calls.filter(([, byReader]) => byReader).map(([index]) => index);

const captured: Element[] = [];

const finger = (type: string, clientX: number, clientY = 10, pointerType = "touch") =>
  act(() => {
    document.querySelector(".pt-stage")!.dispatchEvent(
      Object.assign(new MouseEvent(type, { clientX, clientY, bubbles: true }), {
        pointerId: 1,
        pointerType,
        isPrimary: true,
      }),
    );
  });

function swipe(from: number, to: number, clientY = 10) {
  finger("pointerdown", from);
  finger("pointermove", to, clientY);
  finger("pointerup", to, clientY);
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  viewport = Object.assign(new EventTarget(), { scale: 1 });
  vi.stubGlobal("visualViewport", viewport);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(390);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 400));
  captured.length = 0;
  Element.prototype.hasPointerCapture = () => captured.length > 0;
  Element.prototype.setPointerCapture = function () {
    captured.push(this);
  };
  onFlip.mockClear();
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.body.firstElementChild!);
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("turns once for a swipe beside the drawn page", () => {
  show(layout(4));
  swipe(300, 60);
  expect(turns()).toEqual([5]);
});

it("turns once, when the redraw ends, for a swipe during it", () => {
  show(layout(4));
  show(null);
  swipe(300, 60);
  expect(turns()).toEqual([]);
  show(layout(7));
  expect(turns()).toEqual([8]);
  show(null);
  show(layout(8));
  expect(turns()).toEqual([8]);
});

it("keeps only the last of two swipes during a redraw", () => {
  show(layout(4));
  show(null);
  swipe(300, 60);
  swipe(60, 300);
  show(layout(7));
  expect(turns()).toEqual([6]);
});

it("turns once for a swipe that begins on the old pages and ends during or after the redraw", () => {
  show(layout(4));
  finger("pointerdown", 300);
  show(null);
  finger("pointerup", 60);
  show(layout(4));
  expect(turns()).toEqual([5]);
  finger("pointerdown", 300);
  show(layout(5));
  finger("pointerup", 60);
  expect(turns()).toEqual([5, 6]);
});

it("keeps a sideways finger on the stage, which outlives the page under it, and lets a tap or scroll be", () => {
  show(layout(4));
  finger("pointerdown", 300);
  finger("pointermove", 297);
  finger("pointermove", 280, 200);
  expect(captured).toEqual([]);
  finger("pointermove", 270);
  finger("pointermove", 250);
  expect(captured).toEqual([document.querySelector(".pt-stage")]);
});

it("keeps a still finger on the stage when the page under it is redrawn", () => {
  show(layout(4));
  finger("pointerdown", 300);
  expect(captured).toEqual([]);
  show(null);
  expect(captured).toEqual([document.querySelector(".pt-stage")]);
  finger("pointerup", 300);
  captured.length = 0;
  finger("pointerdown", 300);
  expect(captured).toEqual([document.querySelector(".pt-stage")]);
});

it("turns nothing for a swipe before the book was ever drawn", () => {
  show(null);
  swipe(300, 60);
  show(layout(0));
  expect(turns()).toEqual([]);
});

it("holds no scroll, tap, cancelled move, mouse drag or move of an enlarged page", () => {
  show(layout(4));
  show(null);
  swipe(200, 170, 300);
  swipe(200, 203);
  finger("pointerdown", 300);
  finger("pointercancel", 60);
  finger("pointerup", 60);
  finger("pointerdown", 300, 10, "mouse");
  finger("pointerup", 60, 10, "mouse");
  viewport.scale = 2;
  swipe(300, 60);
  viewport.scale = 1;
  show(layout(4));
  expect(turns()).toEqual([]);
});
