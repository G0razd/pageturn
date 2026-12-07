import { describe, expect, it } from "vitest";
import { textLayerScale } from "../src/reader/textLayerScale.ts";

describe("textLayerScale", () => {
  it("is the CSS width over the unscaled page width", () => {
    expect(textLayerScale(595, 297.5)).toBe(0.5);
    expect(textLayerScale(400, 800)).toBe(2);
  });

  it("falls back to 1 for an empty page", () => {
    expect(textLayerScale(0, 500)).toBe(1);
  });
});
