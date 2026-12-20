// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  blockDirection,
  keepsProperty,
  overridableColors,
  pageColors,
  resolveVariables,
  scopeSelectors,
} from "../src/book/sanitize.ts";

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

describe("book colours", () => {
  it("keeps colours out of the layout stylesheet", () => {
    for (const property of ["color", "background-color", "background-image", "-webkit-text-fill-color"])
      expect(keepsProperty(property, false)).toBe(false);
    expect(keepsProperty("border-top-color", false)).toBe(true);
  });

  it("turns the book's page colours into the page variables", () => {
    expect(pageColors("rgb(0, 0, 0)", "white")).toBe("--paper: white; --ink: rgb(0, 0, 0);");
    expect(pageColors("navy", "")).toBe("--ink: navy;");
    expect(pageColors("", "")).toBe("");
  });

  it("reads a reset page colour as black on white", () => {
    expect(pageColors("initial", "transparent")).toBe("--paper: #fff; --ink: #000;");
  });

  it("follows the book's own variables to a colour", () => {
    const variables = new Map([
      ["--fg", "var(--slate, red)"],
      ["--slate", "#223344"],
      ["--loop", "var(--loop)"],
    ]);
    expect(resolveVariables("var(--fg)", variables)).toBe("#223344");
    expect(resolveVariables("var(--missing, navy)", variables)).toBe("navy");
    expect(resolveVariables("var(--missing)", variables)).toBe("initial");
    expect(resolveVariables("var(--loop)", variables)).toBe("initial");
    expect(resolveVariables("teal", variables)).toBe("teal");
  });

  it("lets the reader override important inline colours only", () => {
    const html = overridableColors('<p style="color: red !important; margin-top: 1px !important">x</p>');
    expect(html).toBe('<p style="color: red; margin-top: 1px !important;">x</p>');
  });
});

describe("blockDirection", () => {
  it("gives way to the blocks' own rules and dir attributes", () => {
    expect(blockDirection(".s", "rtl")).toBe(":where(.s > :not([dir])) { direction: rtl }");
  });
});
