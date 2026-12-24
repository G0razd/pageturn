import { describe, expect, it } from "vitest";
import { plainSvgLinks } from "../src/book/svgLinks.ts";

describe("plainSvgLinks", () => {
  it("turns a drawn link into a plain link, so it is resolved like any other", () => {
    expect(plainSvgLinks('<svg:a class="x" xlink:href="two.xhtml#n1"><text>Two</text></svg:a>')).toBe(
      '<svg:a class="x" href="two.xhtml#n1"><text>Two</text></svg:a>',
    );
  });

  it("does not add a second href to a link that has one", () => {
    const both = '<a href="one.xhtml" xlink:href="two.xhtml">x</a>';
    expect(plainSvgLinks(both)).toBe(both);
  });

  it("reads a file of unfinished links quickly", () => {
    const unfinished = "<a ".repeat(80_000);
    expect(plainSvgLinks(unfinished)).toBe(unfinished);
  });

  it("leaves pictures and other tags alone", () => {
    const picture = '<image xlink:href="map.png"/><animate xlink:href="#a"/>';
    expect(plainSvgLinks(picture)).toBe(picture);
  });
});
