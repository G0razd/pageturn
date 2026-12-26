// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { openHtml } from "../src/book/html.ts";
import { inRootDirection } from "../src/book/rootDirection.ts";

const page = (html: string, body: string) =>
  new DOMParser().parseFromString(`<html ${html}><body ${body}></body></html>`, "text/html");

describe("the direction written on html or body", () => {
  it("runs the chapter from the right", () => {
    expect(inRootDirection("<p>א</p>", page("", 'dir="rtl"'))).toBe('<div dir="rtl"><p>א</p></div>');
    expect(inRootDirection("<p>א</p>", page('dir="RTL"', ""))).toBe('<div dir="rtl"><p>א</p></div>');
    expect(inRootDirection("<p>א</p>", page('dir="rtl"', 'dir="x"'))).toBe('<div dir="rtl"><p>א</p></div>');
  });

  it("leaves other chapters as they were", () => {
    expect(inRootDirection("<p>a</p>", page("", ""))).toBe("<p>a</p>");
    expect(inRootDirection("<p>a</p>", page("", 'dir="ltr"'))).toBe("<p>a</p>");
    expect(inRootDirection("<p>a</p>", page('dir="rtl"', 'dir="ltr"'))).toBe("<p>a</p>");
  });
});

describe("a right-to-left HTML book", () => {
  const chaptersOf = async (attributes: string) => {
    const markup = `<html ${attributes}><body>א<h1>ב</h1><p dir="ltr">b</p><h2>ג</h2><p>ד</p></body></html>`;
    const bytes = new TextEncoder().encode(markup);
    const book = await openHtml({ arrayBuffer: async () => bytes.buffer } as unknown as Blob, "book.html");
    return book.chapters.map(({ html }) => html);
  };

  it("keeps its direction in every chapter, and an element its own", async () => {
    expect(await chaptersOf('dir="rtl"')).toEqual([
      '<div dir="rtl">א</div>',
      '<div dir="rtl"><h1>ב</h1><p dir="ltr">b</p></div>',
      '<div dir="rtl"><h2>ג</h2><p>ד</p></div>',
    ]);
  });

  it("is unchanged without a direction", async () => {
    expect(await chaptersOf("")).toEqual(["א", '<h1>ב</h1><p dir="ltr">b</p>', "<h2>ג</h2><p>ד</p>"]);
  });
});
