// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { usePageSlider } from "../src/reader/usePageSlider.ts";

const onSeek = vi.fn<(fraction: number) => void>();
const onStep = vi.fn<(step: string) => void>();
let root: Root;

function Slider({ fraction }: { fraction: number }) {
  const { shown, inputProps } = usePageSlider({ fraction, onSeek, onStep });
  return (
    <>
      <input type="range" {...inputProps} />
      <output>{shown}</output>
    </>
  );
}

const show = (fraction: number) => act(() => root.render(<Slider fraction={fraction} />));
const input = () => document.querySelector("input")!;
const shown = () => [input().value, document.querySelector("output")!.textContent];
const setNative = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
const fire = (event: Event) => act(() => void input().dispatchEvent(event));
const send = (type: string) => fire(new Event(type, { bubbles: true }));
const move = (value: number, ...types: string[]) => {
  act(() => setNative.call(input(), String(value)));
  types.forEach(send);
};
const key = (type: string, name: string) =>
  fire(new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true }));

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  onSeek.mockClear();
  onStep.mockClear();
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.body.firstElementChild!);
  show(0.1);
});

afterEach(() => act(() => root.unmount()));

it("moves the book when only a change arrives, and follows it again", () => {
  move(500, "change");
  expect(onSeek.mock.calls).toEqual([[0.5]]);
  show(0.6);
  expect(shown()).toEqual(["600", "0.6"]);
});

it("moves the book once when a screen reader sends input and change", () => {
  move(700, "input", "change");
  expect(onSeek.mock.calls).toEqual([[0.7]]);
  show(0.8);
  expect(shown()).toEqual(["800", "0.8"]);
});

it.each(["pointercancel", "focusout"])("shows the real place again after %s", (end) => {
  move(400, "input");
  expect(shown()).toEqual(["400", "0.4"]);
  send(end);
  expect(shown()).toEqual(["100", "0.1"]);
  show(0.2);
  expect(shown()).toEqual(["200", "0.2"]);
  send("change");
  expect(onSeek).not.toHaveBeenCalled();
});

it("turns the book once at the end of a drag, not at every step", () => {
  move(300, "input");
  move(400, "input");
  move(500, "input");
  expect(onSeek).not.toHaveBeenCalled();
  expect(shown()).toEqual(["500", "0.5"]);
  act(() => input().focus());
  send("pointerup");
  expect(onSeek.mock.calls).toEqual([[0.5]]);
  send("change");
  expect(onSeek).toHaveBeenCalledTimes(1);
});

it("adds up the steps of a held key and moves the book when it is let go", () => {
  key("keydown", "ArrowUp");
  move(101, "input", "change");
  key("keydown", "ArrowUp");
  move(102, "input", "change");
  expect(onSeek).not.toHaveBeenCalled();
  key("keyup", "ArrowUp");
  expect(onSeek.mock.calls).toEqual([[0.102]]);
});

it("moves on a change again after the focus left while a key was down", () => {
  key("keydown", "ArrowUp");
  send("focusout");
  move(500, "change");
  expect(onSeek.mock.calls).toEqual([[0.5]]);
});

it("turns one page with the left and right arrows", () => {
  key("keydown", "ArrowRight");
  key("keyup", "ArrowRight");
  key("keydown", "ArrowLeft");
  expect(onStep.mock.calls).toEqual([["next"], ["prev"]]);
  expect(onSeek).not.toHaveBeenCalled();
});
