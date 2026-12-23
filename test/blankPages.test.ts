// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  columnsUnder,
  hasVisibleText,
  inkedColumns,
  keptColumns,
  pageOfColumn,
} from "../src/reader/blankPages.ts";

const SIZE = { contentWidth: 400, gap: 50 };

describe("hasVisibleText", () => {
  it("sees letters, digits and marks", () => {
    expect(hasVisibleText(" a ")).toBe(true);
    expect(hasVisibleText("*")).toBe(true);
  });

  it("ignores spaces, no-break spaces, soft hyphens and zero-width characters", () => {
    expect(hasVisibleText(" \n\t")).toBe(false);
    expect(hasVisibleText(String.fromCharCode(0xa0, 0xad, 0x200b, 0xfeff, 0x3000))).toBe(false);
  });
});

describe("columnsUnder", () => {
  it("finds the column a line stands in", () => {
    expect(columnsUnder({ left: 450, right: 850 }, SIZE)).toEqual([1]);
  });

  it("covers every column a wide block runs over", () => {
    expect(columnsUnder({ left: 0, right: 1000 }, SIZE)).toEqual([0, 1, 2]);
  });

  it("does not reach a column it only touches", () => {
    expect(columnsUnder({ left: 0, right: 451 }, SIZE)).toEqual([0]);
  });

  it("keeps a sliver in its own column", () => {
    expect(columnsUnder({ left: 450, right: 451 }, SIZE)).toEqual([1]);
  });
});

describe("keptColumns", () => {
  it("drops blank columns at the start, inside and at the end", () => {
    expect(keptColumns([false, true, false, false, true, false], false)).toEqual([1, 4]);
  });

  it("keeps the first column of a part that shares its page with the part before", () => {
    expect(keptColumns([false, false, true], true)).toEqual([0, 2]);
  });

  it("keeps nothing of a blank chapter", () => {
    expect(keptColumns([false, false], false)).toEqual([]);
    expect(keptColumns([false, false], true)).toEqual([]);
  });
});

describe("pageOfColumn", () => {
  it("finds the page that shows a column", () => {
    expect(pageOfColumn([1, 4, 5], 4)).toBe(1);
  });

  it("goes to the next page with content from a dropped column", () => {
    expect(pageOfColumn([1, 4, 5], 2)).toBe(1);
    expect(pageOfColumn([1, 4, 5], 0)).toBe(0);
  });

  it("stays on the last page after the last content", () => {
    expect(pageOfColumn([1, 4, 5], 9)).toBe(2);
    expect(pageOfColumn([], 3)).toBe(0);
  });
});

describe("inkedColumns", () => {
  const rectsOf = (element: Element | null) =>
    (element?.getAttribute("data-columns") ?? "")
      .split(" ")
      .filter(Boolean)
      .map((column) => ({
        left: Number(column) * 450,
        right: Number(column) * 450 + 300,
        width: 300,
        height: Number(element?.getAttribute("data-height") ?? 20),
      }));

  const inked = (html: string, count: number) => {
    const columns = document.createElement("div");
    columns.style.visibility = "hidden";
    columns.innerHTML = html;
    document.body.replaceChildren(columns);
    Element.prototype.getClientRects = function (this: Element) {
      return rectsOf(this) as unknown as DOMRectList;
    };
    Range.prototype.getClientRects = function (this: Range) {
      return rectsOf(this.startContainer.parentElement) as unknown as DOMRectList;
    };
    const result = inkedColumns(columns, SIZE, count);
    expect(columns.style.visibility).toBe("hidden");
    return result;
  };

  const rects = { element: Element.prototype.getClientRects, range: Range.prototype.getClientRects };

  afterEach(() => {
    Element.prototype.getClientRects = rects.element;
    Range.prototype.getClientRects = rects.range;
  });

  it("marks the columns that hold text", () => {
    expect(inked('<p data-columns="0 2">text</p>', 4)).toEqual([true, false, true, false]);
  });

  it("leaves blank paragraphs, empty boxes and separator lines unmarked", () => {
    expect(
      inked('<p data-columns="0">&nbsp;</p><div data-columns="1"></div><hr data-columns="2">', 3),
    ).toEqual([false, false, false]);
  });

  it("leaves hidden text and hidden pictures unmarked", () => {
    expect(
      inked(
        '<p style="visibility:hidden" data-columns="0">text</p><video style="visibility:hidden" data-columns="1"></video>',
        2,
      ),
    ).toEqual([false, false]);
  });

  it("marks pictures and empty boxes with a background picture", () => {
    expect(
      inked(
        '<svg data-columns="0"></svg><div style="background-image:url(a.png)" data-columns="1"></div>',
        3,
      ),
    ).toEqual([true, true, false]);
  });

  it("keeps the column of a picture that is still loading", () => {
    const complete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "complete")!;
    Object.defineProperty(HTMLImageElement.prototype, "complete", { configurable: true, value: false });
    try {
      expect(inked('<img data-height="0" data-columns="1">', 2)).toEqual([false, true]);
    } finally {
      Object.defineProperty(HTMLImageElement.prototype, "complete", complete);
    }
  });
});
