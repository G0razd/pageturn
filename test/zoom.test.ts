import { expect, it } from "vitest";
import { isEnlarged, mayTurn } from "../src/reader/zoom.ts";

it("counts a page as enlarged only when the reader can see it", () => {
  expect([0.9, 1, 1.03, 1.1, 3].map(isEnlarged)).toEqual([false, false, false, true, true]);
});

it("lets a finger turn at normal size only, and the mouse at any size", () => {
  expect(mayTurn(true, 1)).toBe(true);
  expect(mayTurn(true, 2)).toBe(false);
  expect(mayTurn(false, 2)).toBe(true);
});
