import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { positionSaver } from "../src/reader/positionSaver.ts";

describe("positionSaver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves only the last page of a fast flip through the book", () => {
    const save = vi.fn();
    const saver = positionSaver<number>(save);
    saver.report(1);
    vi.advanceTimersByTime(400);
    saver.report(2);
    vi.advanceTimersByTime(400);
    expect(save.mock.calls).toEqual([]);
    vi.advanceTimersByTime(400);
    expect(save.mock.calls).toEqual([[2]]);
  });

  it("saves at once when the reader closes, and not again later", () => {
    const save = vi.fn();
    const saver = positionSaver<number>(save);
    saver.report(7);
    saver.flush();
    expect(save.mock.calls).toEqual([[7]]);
    vi.advanceTimersByTime(5000);
    saver.flush();
    expect(save.mock.calls).toEqual([[7]]);
  });

  it("saves nothing that was dropped", () => {
    const save = vi.fn();
    const saver = positionSaver<number>(save);
    saver.report(7);
    saver.drop();
    vi.advanceTimersByTime(5000);
    saver.flush();
    expect(save).not.toHaveBeenCalled();
  });
});
