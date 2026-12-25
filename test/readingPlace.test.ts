// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { fractionAt, placeAtLine } from "../src/reader/readingPlace.ts";

const box = (top: number, height: number) =>
  ({ top, height, left: 0, width: 300, bottom: top + height }) as DOMRect;

describe("fractionAt", () => {
  it("says how far down an element the reading line is", () => {
    expect(fractionAt(150, { top: 100, height: 200 })).toBe(0.25);
    expect(fractionAt(50, { top: 100, height: 200 })).toBe(0);
    expect(fractionAt(500, { top: 100, height: 200 })).toBe(1);
    expect(fractionAt(100, { top: 100, height: 0 })).toBe(0);
  });
});

describe("placeAtLine", () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  function page() {
    document.body.innerHTML =
      '<aside></aside><article><section data-unit="3"><p>One</p><p>Two</p></section></article>';
    const [first, second] = document.querySelectorAll("p");
    const article = document.querySelector("article")!;
    const section = document.querySelector("section")!;
    article.getBoundingClientRect = () => box(0, 400);
    first!.getBoundingClientRect = () => box(0, 90);
    second!.getBoundingClientRect = () => box(110, 200);
    document.elementsFromPoint = (_x, y) => [
      document.querySelector("aside")!,
      ...(y < 90 ? [first!] : y >= 110 ? [second!] : []),
      section,
      article,
      document.body,
    ];
    return { article, section, second: second! };
  }

  it("finds the paragraph under the reading line behind an open panel", () => {
    const { article, section, second } = page();
    expect(placeAtLine(article, 160)).toEqual({ section, element: second, fraction: 0.25 });
  });

  it("takes the next paragraph when the line falls between two", () => {
    const { article, second } = page();
    expect(placeAtLine(article, 100)).toMatchObject({ element: second, fraction: 0 });
  });

  it("finds nothing outside the text", () => {
    const { article } = page();
    document.elementsFromPoint = () => [document.body];
    expect(placeAtLine(article, 100)).toBeNull();
  });
});
