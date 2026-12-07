import { describe, expect, it } from "vitest";
import { isMiddleThird, revealOnPointer } from "../src/reader/immersive.ts";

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

describe("revealOnPointer", () => {
  it("shows the bars at the top and bottom edge", () => {
    expect(revealOnPointer(10, 800, false)).toBe(true);
    expect(revealOnPointer(790, 800, false)).toBe(true);
  });

  it("keeps hidden bars hidden in the middle", () => {
    expect(revealOnPointer(400, 800, false)).toBe(false);
  });

  it("hides shown bars when the pointer moves well away", () => {
    expect(revealOnPointer(400, 800, true)).toBe(false);
  });

  it("keeps shown bars while the pointer is near them", () => {
    expect(revealOnPointer(100, 800, true)).toBe(true);
  });
});
