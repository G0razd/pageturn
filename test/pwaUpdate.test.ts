// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyUpdateOnReturn, canApplyUpdate } from "../src/pwaUpdate.ts";

describe("canApplyUpdate", () => {
  it("updates in the library and on the home page", () => {
    expect(canApplyUpdate("#/library", false)).toBe(true);
    expect(canApplyUpdate("", false)).toBe(true);
  });

  it("waits while a book is open or opening", () => {
    expect(canApplyUpdate("#/read/abc", false)).toBe(false);
    expect(canApplyUpdate("#/library", true)).toBe(false);
  });

  it("waits while the converter is open", () => {
    expect(canApplyUpdate("#/convert?to=epub", false)).toBe(false);
  });
});

describe("applyUpdateOnReturn", () => {
  const goTo = (hash: string) => {
    window.history.replaceState(null, "", hash);
    window.dispatchEvent(new Event("hashchange"));
    vi.advanceTimersByTime(1000);
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("leaves the open page alone, then updates once on the way back to the library", () => {
    const update = vi.fn();
    document.body.innerHTML = '<div class="pt-reader"></div>';
    applyUpdateOnReturn(update);
    document.dispatchEvent(new Event("visibilitychange"));
    goTo("#/read/abc");
    expect(update).toHaveBeenCalledTimes(0);
    document.body.innerHTML = "";
    goTo("#/library");
    goTo("#/");
    expect(update).toHaveBeenCalledTimes(1);
  });
});
