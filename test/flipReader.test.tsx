// @vitest-environment jsdom
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PageSource } from "../src/reader/bookEngine.ts";
import { FlipBook, type FlipBookHandle } from "../src/reader/FlipBook.tsx";

const onFlip = vi.fn<(index: number, byReader: boolean) => void>();
const flip = createRef<FlipBookHandle>();
let root: Root;

const layout = (startPage: number): PageSource => ({
  count: 12,
  width: 300,
  height: 400,
  spread: false,
  startPage,
  fill: () => undefined,
});

const show = (source: PageSource) =>
  act(() => root.render(<FlipBook ref={flip} source={source} turn="none" light onFlip={onFlip} />));

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  onFlip.mockClear();
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.body.firstElementChild!);
});

afterEach(() => act(() => root.unmount()));

it("tells a page turn of the reader from a new layout", () => {
  show(layout(4));
  expect(onFlip.mock.calls).toEqual([[4, false]]);
  act(() => flip.current!.next());
  expect(onFlip.mock.lastCall).toEqual([5, true]);
  show(layout(7));
  expect(onFlip.mock.lastCall).toEqual([7, false]);
  act(() => flip.current!.turnTo(7));
  expect(onFlip.mock.lastCall).toEqual([7, true]);
});
