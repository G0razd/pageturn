import { describe, expect, it } from "vitest";
import { blockDirection, keepsProperty, scopeSelectors } from "../src/book/sanitize.ts";

describe("scopeSelectors", () => {
  it("maps the root elements onto the scope", () => {
    expect(scopeSelectors("body", ".s")).toEqual({ inner: [], root: true });
    expect(scopeSelectors("html body.calibre p", ".s")).toEqual({ inner: [".s p"], root: false });
    expect(scopeSelectors(":root > div", ".s")).toEqual({ inner: [".s div"], root: false });
  });

  it("prefixes every selector in a list", () => {
    expect(scopeSelectors("p.first, h1 + p", ".s")).toEqual({
      inner: [".s p.first", ".s h1 + p"],
      root: false,
    });
  });

  it("finds the root anywhere in a list", () => {
    expect(scopeSelectors("html, body", ".s")).toEqual({ inner: [], root: true });
    expect(scopeSelectors("div, body", ".s")).toEqual({ inner: [".s div"], root: true });
  });

  it("does not treat a class that starts with body as the root", () => {
    expect(scopeSelectors(".bodytext", ".s")).toEqual({ inner: [".s .bodytext"], root: false });
    expect(scopeSelectors("bodytext", ".s")).toEqual({ inner: [".s bodytext"], root: false });
  });
});

describe("keepsProperty", () => {
  it("drops what would move or resize the page box from the root only", () => {
    for (const property of ["margin-left", "padding-top", "max-width", "border-left-width", "direction"]) {
      expect(keepsProperty(property, true)).toBe(false);
      expect(keepsProperty(property, false)).toBe(true);
    }
  });

  it("keeps the text style of the root and never the book's own columns", () => {
    expect(keepsProperty("text-align", true)).toBe(true);
    expect(keepsProperty("column-count", false)).toBe(false);
  });
});

describe("blockDirection", () => {
  it("gives way to the blocks' own rules and dir attributes", () => {
    expect(blockDirection(".s", "rtl")).toBe(":where(.s > :not([dir])) { direction: rtl }");
  });
});
