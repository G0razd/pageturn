import { describe, expect, it } from "vitest";
import {
  anchorPage,
  dragProgress,
  flipRoles,
  heldPage,
  pagesOf,
  placementOf,
  dragDirection,
  shouldCompleteDrag,
  prefetchOrder,
  spreadCount,
  spreadOfPage,
  stackDepth,
  tapDirection,
} from "../src/reader/spreads.ts";

describe("spreads", () => {
  it("puts the cover alone on the right and pairs the rest", () => {
    expect(spreadCount(7, true)).toBe(4);
    expect(spreadCount(6, true)).toBe(4);
    expect(pagesOf(0, 7, true)).toEqual({ left: null, right: 0 });
    expect(pagesOf(1, 7, true)).toEqual({ left: 1, right: 2 });
    expect(pagesOf(3, 6, true)).toEqual({ left: 5, right: null });
  });

  it("maps a page to its spread and back to the spread's first page", () => {
    expect(spreadOfPage(0, true)).toBe(0);
    expect(spreadOfPage(3, true)).toBe(2);
    expect(spreadOfPage(4, true)).toBe(2);
    expect(anchorPage(2, 7, true)).toBe(3);
    expect(anchorPage(0, 7, true)).toBe(0);
    expect(spreadOfPage(5, false)).toBe(5);
    expect(spreadCount(5, false)).toBe(5);
  });

  it("places odd pages left only in a spread", () => {
    expect(placementOf(3, true)).toBe("left");
    expect(placementOf(4, true)).toBe("right");
    expect(placementOf(3, false)).toBe("right");
  });

  it("turns the right page over the spine going forward", () => {
    expect(flipRoles(1, 2, 9, true)).toEqual({ direction: 1, stay: 1, under: 4, front: 2, back: 3 });
    expect(flipRoles(0, 1, 9, true)).toEqual({ direction: 1, stay: null, under: 2, front: 0, back: 1 });
  });

  it("turns the left page back going backward, also on a jump", () => {
    expect(flipRoles(2, 1, 9, true)).toEqual({ direction: -1, stay: 4, under: 1, front: 3, back: 2 });
    expect(flipRoles(4, 0, 9, true)).toEqual({ direction: -1, stay: 8, under: null, front: 7, back: 0 });
  });

  it("lifts a single page away or brings the previous one back", () => {
    expect(flipRoles(4, 5, 9, false)).toEqual({ direction: 1, stay: null, under: 5, front: 4, back: null });
    expect(flipRoles(4, 3, 9, false)).toEqual({ direction: -1, stay: 4, under: null, front: null, back: 3 });
  });

  it("grows the page stack with the page count, capped", () => {
    expect(stackDepth(0)).toBe(0);
    expect(stackDepth(100)).toBe(5.5);
    expect(stackDepth(5000)).toBe(16);
  });

  it("follows the pointer against the turn direction", () => {
    expect(dragProgress(-200, 1, 400)).toBe(0.5);
    expect(dragProgress(200, 1, 400)).toBe(0);
    expect(dragProgress(300, -1, 400)).toBe(0.75);
    expect(dragProgress(-900, 1, 400)).toBe(1);
  });

  it("completes a drag past a third or on a quick flick", () => {
    expect(shouldCompleteDrag(0.4, 0, 1)).toBe(true);
    expect(shouldCompleteDrag(0.2, 0, 1)).toBe(false);
    expect(shouldCompleteDrag(0.1, -0.8, 1)).toBe(true);
    expect(shouldCompleteDrag(0.1, 0.8, 1)).toBe(false);
  });

  it("lets a finger swipe either way from any part of the page", () => {
    expect(dragDirection("touch", -40, -1)).toBe(1);
    expect(dragDirection("touch", 40, 1)).toBe(-1);
    expect(dragDirection("pen", -40, -1)).toBe(1);
  });

  it("keeps a mouse on the page corner it grabbed", () => {
    expect(dragDirection("mouse", -40, -1)).toBe(-1);
    expect(dragDirection("mouse", 40, 1)).toBe(1);
  });

  it("prefetches the pages ahead first, nearest first, inside the book", () => {
    expect(prefetchOrder(10, 2, 3, 100)).toEqual([11, 9, 12, 8, 13]);
    expect(prefetchOrder(1, 3, 2, 4)).toEqual([2, 0, 3]);
  });
});

describe("heldPage", () => {
  it("holds the right page of the shown spread", () => {
    expect(heldPage(4, 3, true)).toBe(4);
    expect(heldPage(5, 3, true)).toBe(3);
  });

  it("follows the shown page when one page is shown", () => {
    expect(heldPage(4, 3, false)).toBe(3);
    expect(heldPage(3, 3, false)).toBe(3);
  });
});

describe("tapDirection", () => {
  const taps = [0.1, 0.4, 0.6, 0.9];
  const directions = (context: { spread: boolean; focus: boolean; touch: boolean }) =>
    taps.map((x) => tapDirection(x, context));

  it("leaves a touch in the middle of a spread to the bars in Focus", () => {
    expect(directions({ spread: true, focus: true, touch: true })).toEqual([-1, null, null, 1]);
  });

  it("turns a spread from any point outside Focus", () => {
    expect(directions({ spread: true, focus: false, touch: true })).toEqual([-1, -1, 1, 1]);
  });

  it("turns a spread from any point with a mouse", () => {
    expect(directions({ spread: true, focus: true, touch: false })).toEqual([-1, -1, 1, 1]);
  });

  it("always leaves the middle of a single page free", () => {
    expect(directions({ spread: false, focus: false, touch: false })).toEqual([-1, null, null, 1]);
  });
});
