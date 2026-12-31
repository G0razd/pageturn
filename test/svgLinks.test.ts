import { describe, expect, it } from "vitest";
import { plainSvgLinks, xlinkSvgPictures } from "../src/book/svgLinks.ts";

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

describe("xlinkSvgPictures", () => {
  const XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"';

  it.each([
    [
      "a plain address",
      '<svg:image width="9" href="map.png"/>',
      `<svg:image width="9" ${XLINK} xlink:href="map.png"/>`,
    ],
    [
      "a tag that declares the prefix itself",
      `<image ${XLINK} href="map.png"/>`,
      `<image ${XLINK} xlink:href="map.png"/>`,
    ],
    [
      "both forms, where the plain one wins",
      '<image xl:href="old.png" href="map.png"/>',
      `<image ${XLINK} xlink:href="map.png"/>`,
    ],
  ])("writes %s in the form that is resolved", (_, written, resolved) => {
    expect(xlinkSvgPictures(written)).toBe(resolved);
  });

  it("leaves a resolved picture and other tags alone", () => {
    const markup = '<image xlink:href="map.png"/><a href="two.xhtml">x</a><img src="a.png"/>';
    expect(xlinkSvgPictures(markup)).toBe(markup);
  });

  it("reads a file of unfinished pictures quickly", () => {
    const unfinished = "<image ".repeat(80_000);
    expect(xlinkSvgPictures(unfinished)).toBe(unfinished);
  });
});
