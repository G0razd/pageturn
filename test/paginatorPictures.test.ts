// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from "vitest";
import type { ReflowBook } from "../src/book/types.ts";
import { pageGeometry } from "../src/reader/layout.ts";
import { Paginator, reflowSource } from "../src/reader/paginator.ts";

const SQUEEZED = 1400;
const APART = 2200;
const WIDE = '<img style="float: left; width: 332px">';
const NARROW = '<img style="float: left; width: 90px">';
const geometry = { ...pageGeometry(500, 700), contentWidth: 371, gap: 56 };

const isApart = (element: Element) => !!element.querySelector('[style*="calc"]');

const book = {
  kind: "reflow",
  title: "Alice",
  author: "Carroll",
  chapters: [NARROW, WIDE, NARROW].map((picture) => ({ html: `<p>Text</p>${picture}`, text: "Text" })),
} as unknown as ReflowBook;

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return isApart(this) ? APART : SQUEEZED;
    },
  });
  HTMLImageElement.prototype.decode = () => Promise.resolve();
  Range.prototype.getClientRects = () =>
    [{ left: 0, right: 3000, width: 3000, height: 20 }] as unknown as DOMRectList;
  document.body.style.fontSize = "17px";
});

afterEach(() => {
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth;
  delete (HTMLImageElement.prototype as unknown as Record<string, unknown>).decode;
  delete (Range.prototype as unknown as Record<string, unknown>).getClientRects;
  document.body.replaceChildren();
});

async function paginated() {
  const paginator = new Paginator(book, geometry, document.body);
  document.querySelector<HTMLElement>(".pt-measure > .pt-columns")!.style.fontSize = "17px";
  await paginator.paginate(
    () => false,
    () => undefined,
  );
  return paginator;
}

it("counts the pages after the wide picture took its own line", async () => {
  const paginator = await paginated();
  expect(paginator.counts).toEqual([3, 5, 3]);
  expect(paginator.map.total).toBe(12);
});

it("draws the page as it was measured, so a place opens on the same text", async () => {
  const paginator = await paginated();
  const source = reflowSource({ book, paginator, startPage: 0, chapterTitles: ["", "", ""] });
  const draw = (index: number) => {
    const page = document.createElement("div");
    source.fill(index, page);
    return page.querySelector<HTMLElement>(".pt-columns")!;
  };
  const place = paginator.map.indexOf({ unit: 1, progress: 0.6 });
  expect(place).toBe(7);
  expect(draw(place).dataset.unit).toBe("1");
  expect(isApart(draw(place))).toBe(true);
  expect(isApart(draw(1))).toBe(false);
});

it("looks an anchor or a search hit up in the same layout", async () => {
  const paginator = await paginated();
  await paginator.pageOfText(1, 0, 4);
  expect(isApart(document.querySelector(".pt-measure")!)).toBe(true);
});
