// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  blockDirection,
  keepsProperty,
  overridableColors,
  pageColors,
  resolveVariables,
  rootElement,
  sanitizeHtml,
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

describe("rootElement", () => {
  it("tells the page elements from what is inside them", () => {
    expect(rootElement("html")).toBe("html");
    expect(rootElement(":root")).toBe("html");
    expect(rootElement("html > body.calibre")).toBe("body");
    expect(rootElement("body p")).toBeNull();
    expect(rootElement(".body")).toBeNull();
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

describe("vertical text", () => {
  it.each(["writing-mode", "-webkit-writing-mode", "-epub-writing-mode"])(
    "drops %s everywhere",
    (property) => {
      expect(keepsProperty(property, true)).toBe(false);
      expect(keepsProperty(property, false)).toBe(false);
    },
  );

  it("is laid out horizontally when an element asks for it itself", () => {
    expect(sanitizeHtml('<div style="writing-mode: vertical-rl; margin-top: 1px">縦</div>')).toBe(
      '<div style="margin-top: 1px;">縦</div>',
    );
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

describe("sanitizeHtml links", () => {
  const svg = (content: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${content}</svg>`;

  it("drops a link that opens a file of the book as a page", () => {
    for (const link of [
      svg('<a xlink:href="blob:https://x.test/1"><text>Go</text></a>'),
      svg('<a href="blob:https://x.test/1"><text>Go</text></a>'),
      svg('<a xlink:href=" BLOB:https://x.test/1"><text>Go</text></a>'),
      svg('<a xlink:href="b&#10;lob:https://x.test/1"><text>Go</text></a>'),
      svg('<a xlink:href="data:text/html,hi"><text>Go</text></a>'),
      '<a href="blob:https://x.test/1">Go</a>',
      '<a href="data:text/html,hi">Go</a>',
    ]) {
      const html = sanitizeHtml(link);
      expect(html, link).toContain("Go");
      expect(html, link).not.toMatch(/href/);
    }
  });

  it("keeps pictures from the book's files", () => {
    expect(sanitizeHtml(svg('<image xlink:href="blob:https://x.test/2"></image>'))).toContain(
      'xlink:href="blob:https://x.test/2"',
    );
    expect(sanitizeHtml('<img src="blob:https://x.test/3">')).toBe('<img src="blob:https://x.test/3">');
  });

  it("keeps chapter and web links", () => {
    const chapter = sanitizeHtml(svg('<a href="#c1" data-unit="1"><text>Go</text></a>'));
    expect(chapter).toContain('<a href="#c1" data-unit="1">');
    expect(sanitizeHtml('<a href="https://x.test/">Go</a>')).toBe('<a href="https://x.test/">Go</a>');
  });
});
