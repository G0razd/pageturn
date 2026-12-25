import { describe, expect, it } from "vitest";
import { startPlace, turnedPlace } from "../src/library/startPlace.ts";

const MINE = { unit: 12, progress: 0.4 };
const READ = { location: MINE, fraction: 0.4 };
const FRIENDS = { unit: 3, progress: 0.25 };

describe("startPlace", () => {
  it("opens at the reader's own place and offers the linked one", () => {
    expect(startPlace(READ, FRIENDS)).toEqual({
      start: { unit: 12, progress: 0.4 },
      other: { unit: 3, progress: 0.25 },
    });
  });

  it("offers a place in the same chapter too", () => {
    expect(startPlace(READ, { unit: 12, progress: 0.41 }).other).toEqual({ unit: 12, progress: 0.41 });
  });

  it("opens a new book at the linked place", () => {
    expect(startPlace(undefined, FRIENDS)).toEqual({ start: { unit: 3, progress: 0.25 } });
  });

  it("opens at the linked place when the book was never read past its start", () => {
    expect(startPlace({ location: { unit: 0, progress: 0 } }, FRIENDS)).toEqual({
      start: { unit: 3, progress: 0.25 },
    });
  });

  it("opens at the linked place when a scrolled book was never moved", () => {
    const top = { location: { unit: 0, progress: 0.01 }, fraction: 0 };
    expect(startPlace(top, FRIENDS)).toEqual({ start: { unit: 3, progress: 0.25 } });
    expect(startPlace(top, undefined)).toEqual({ start: { unit: 0, progress: 0.01 } });
  });

  it("keeps the saved place when none is asked for", () => {
    expect(startPlace(READ, undefined)).toEqual({ start: { unit: 12, progress: 0.4 } });
    expect(startPlace(READ, null)).toEqual({ start: { unit: 12, progress: 0.4 } });
  });

  it("offers nothing when the link was made at the saved place", () => {
    expect(startPlace({ location: { unit: 12, progress: 0.40037 } }, MINE)).toEqual({
      start: { unit: 12, progress: 0.40037 },
    });
  });

  it("starts a new book at its beginning", () => {
    expect(startPlace(undefined, undefined)).toEqual({ start: { unit: 0, progress: 0 } });
  });
});

describe("turnedPlace", () => {
  it("asks for no place when no page of the sample was turned", () => {
    expect(turnedPlace({ unit: 0, progress: 0 })).toBeUndefined();
  });

  it("asks for the page the visitor turned to", () => {
    expect(turnedPlace({ unit: 0, progress: 0.1 })).toEqual({ unit: 0, progress: 0.1 });
    expect(turnedPlace({ unit: 2, progress: 0 })).toEqual({ unit: 2, progress: 0 });
  });
});
