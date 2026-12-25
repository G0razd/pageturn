import { describe, expect, it } from "vitest";
import { screenTarget } from "../src/reader/screenScroll.ts";

const scroller = { scrollTop: 1000, scrollHeight: 5000, clientHeight: 800 };

describe("screenTarget", () => {
  it("moves most of a screen and keeps an overlap", () => {
    expect(screenTarget(scroller, 1, null, 0)).toBe(1680);
    expect(screenTarget(scroller, -1, null, 0)).toBe(320);
  });

  it("counts a second press from where the running scroll ends", () => {
    expect(screenTarget(scroller, 1, { top: 1680, until: 600 }, 200)).toBe(2360);
    expect(screenTarget(scroller, 1, { top: 1680, until: 600 }, 600)).toBe(1680);
  });

  it("stops at both ends", () => {
    expect(screenTarget({ ...scroller, scrollTop: 100 }, -1, null, 0)).toBe(0);
    expect(screenTarget({ ...scroller, scrollTop: 4000 }, 1, null, 0)).toBe(4200);
    expect(screenTarget({ scrollTop: 0, scrollHeight: 500, clientHeight: 800 }, 1, null, 0)).toBe(0);
  });
});
