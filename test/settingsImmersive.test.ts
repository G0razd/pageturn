import { describe, expect, it } from "vitest";
import { isMiddleThird, isOver, revealOnPointer } from "../src/reader/immersive.ts";

describe("isMiddleThird", () => {
  it("accepts the middle of the screen only", () => {
    expect(isMiddleThird(500, 900)).toBe(true);
    expect(isMiddleThird(100, 900)).toBe(false);
    expect(isMiddleThird(800, 900)).toBe(false);
  });

  it("rejects a zero width", () => {
    expect(isMiddleThird(0, 0)).toBe(false);
  });
});

it("tells a pointer over the reader from one elsewhere on the page", () => {
  const box = { left: 100, right: 500, top: 50, bottom: 350 };
  expect(isOver(box, 300, 60)).toBe(true);
  expect(isOver(box, 300, 20)).toBe(false);
  expect(isOver(box, 300, 400)).toBe(false);
  expect(isOver(box, 40, 60)).toBe(false);
  expect(isOver(box, 600, 60)).toBe(false);
});

describe("revealOnPointer", () => {
  it("shows the bars at the top and bottom edge", () => {
    expect(revealOnPointer("mouse", 10, 800, false)).toBe(true);
    expect(revealOnPointer("mouse", 790, 800, false)).toBe(true);
  });

  it("keeps hidden bars hidden in the middle", () => {
    expect(revealOnPointer("mouse", 400, 800, false)).toBe(false);
  });

  it("hides shown bars when the pointer moves well away", () => {
    expect(revealOnPointer("mouse", 400, 800, true)).toBe(false);
  });

  it("keeps shown bars while the pointer is near them", () => {
    expect(revealOnPointer("mouse", 100, 800, true)).toBe(true);
  });

  it("leaves the bars as they are for a finger or a pen, whose tap toggles them", () => {
    expect(revealOnPointer("touch", 400, 800, true)).toBe(true);
    expect(revealOnPointer("pen", 400, 800, true)).toBe(true);
    expect(revealOnPointer("touch", 10, 800, false)).toBe(false);
  });
});
