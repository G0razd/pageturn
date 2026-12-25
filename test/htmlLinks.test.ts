// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { openHtml } from "../src/book/html.ts";

async function openPage(body: string) {
  const bytes = new TextEncoder().encode(
    `<html><head><title>Kniha</title></head><body>${body}</body></html>`,
  );
  const file = { arrayBuffer: async () => bytes.buffer } as unknown as Blob;
  const book = await openHtml(file, "kniha.html");
  return book.chapters.map(({ html }) => {
    const chapter = document.createElement("div");
    chapter.innerHTML = html;
    return chapter;
  });
}

function follow(chapters: HTMLElement[], label: string) {
  const links = chapters.flatMap((chapter) => Array.from(chapter.querySelectorAll("a")));
  const link = links.find((candidate) => candidate.textContent === label)!;
  const anchor = link.getAttribute("data-anchor");
  if (!anchor) return null;
  const unit = Number(link.getAttribute("data-unit"));
  const place = Array.from(chapters[unit]!.querySelectorAll("[id]")).find((element) => element.id === anchor);
  return [unit, link.getAttribute("href") === `#${anchor}`, place?.closest("p, h1, h2")?.textContent];
}

describe("links in an HTML book", () => {
  it("lead to an <a name> place in another chapter and back", async () => {
    const chapters = await openPage(
      '<p><a name="back"></a>Text<a href="#note12">12</a></p><h2>Notes</h2><p><a name="note12">Note</a> <a href="#back">up</a></p>',
    );
    expect(follow(chapters, "12")).toEqual([1, true, "Note up"]);
    expect(follow(chapters, "up")).toEqual([0, true, "Text12"]);
  });

  it("lead to places named like a property of the document", async () => {
    const chapters = await openPage(
      '<p><a href="#title">T</a><a href="#links">L</a><a href="#images">I</a></p><h1><a name="title"></a>One</h1><h2><a name="links">Two</a></h2><h2 id="images">Three</h2>',
    );
    expect(follow(chapters, "T")).toEqual([1, true, "One"]);
    expect(follow(chapters, "L")).toEqual([2, true, "Two"]);
    expect(follow(chapters, "I")).toEqual([3, true, "Three"]);
  });

  it("lead to a place that has both a name and another id, by either", async () => {
    const chapters = await openPage(
      '<p><a href="#old">old</a><a href="#new">new</a></p><h2>Two</h2><p><a id="new" name="old">Place</a></p>',
    );
    expect(follow(chapters, "old")).toEqual([1, true, "Place"]);
    expect(follow(chapters, "new")).toEqual([1, true, "Place"]);
  });

  it("lead to the chapter when the place stands right before its heading", async () => {
    const chapters = await openPage(
      '<p><a href="#two">go</a></p><p>End of one.</p>\n<a name="two"></a>\n<h2>Two</h2><p>Text</p>',
    );
    expect(follow(chapters, "go")).toEqual([1, true, "Two"]);
  });

  it("stay in the chapter that holds the words of the place", async () => {
    const chapters = await openPage(
      '<p><a href="#end">go</a></p><div><p>End</p></div><a name="end">Last words</a><h2>Two</h2>',
    );
    expect(chapters[1]!.textContent).toBe("Two");
    expect(chapters[0]!.querySelector("#c0-pt-end")!.textContent).toBe("Last words");
  });

  it("stay plain text when the place does not exist, and open other sites in a new tab", async () => {
    const chapters = await openPage(
      '<p><a href="#nowhere">lost</a><a href="https://example.org/">out</a><a name="x" href="javascript:alert(1)">bad</a></p>',
    );
    const [lost, out, bad] = Array.from(chapters[0]!.querySelectorAll("a"));
    expect(lost!.hasAttribute("href")).toBe(false);
    expect([out!.getAttribute("href"), out!.target]).toEqual(["https://example.org/", "_blank"]);
    expect(bad!.hasAttribute("href")).toBe(false);
  });
});
