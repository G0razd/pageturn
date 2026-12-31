// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { openEpub } from "../src/book/epub.ts";

const CONTAINER =
  '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
const PACKAGE = `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">lantern</dc:identifier><dc:title>Lantern Tales</dc:title></metadata><manifest>
<item id="one" href="one.xhtml" media-type="application/xhtml+xml"/>
<item id="lamp" href="lamp.gif" media-type="image/gif"/>
<item id="map" href="map.svg" media-type="image/svg+xml"/>
<item id="clip" href="clip.mp4" media-type="video/mp4"/>
</manifest><spine><itemref idref="one"/></spine></package>`;
const LAMP = "GIF89a lamp";
const MAP = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>';

async function show(body: string) {
  const files = {
    "META-INF/container.xml": CONTAINER,
    "book.opf": PACKAGE,
    "one.xhtml": `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Page</title></head><body>${body}</body></html>`,
    "lamp.gif": LAMP,
    "map.svg": MAP,
    "clip.mp4": "film",
  };
  const bytes = zipSync(
    Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])),
  );
  const book = await openEpub({ arrayBuffer: async () => new Uint8Array(bytes).buffer } as unknown as Blob);
  const holder = document.createElement("div");
  holder.innerHTML = book.chapters[0]!.html;
  return holder;
}

async function fileAt(url: string | null) {
  expect(url).toMatch(/^blob:/);
  return (await fetch(url!)).text();
}

describe("an EPUB picture drawn with an SVG image", () => {
  it.each([
    ["a plain href", '<svg xmlns="http://www.w3.org/2000/svg"><image href="lamp.gif"/></svg>'],
    [
      "both kinds of href",
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="gone.gif" href="lamp.gif"/></svg>',
    ],
    [
      "an xlink:href",
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="lamp.gif"/></svg>',
    ],
  ])("shows with %s", async (_, body) => {
    const picture = (await show(body)).querySelector("image")!;
    expect(await fileAt(picture.getAttribute("xlink:href"))).toBe(LAMP);
  });
});

describe("an EPUB object", () => {
  it("shows as a picture with its size, place and description", async () => {
    const holder = await show(
      '<object id="m" class="plate" width="40" data="map.svg" type="image/svg+xml"><p>A map of\n the bay</p></object>',
    );
    const picture = holder.querySelector("img")!;
    expect(await fileAt(picture.getAttribute("src"))).toContain("M0 0");
    expect(picture.getAttribute("alt")).toBe("A map of the bay");
    expect(picture.getAttribute("width")).toBe("40");
    expect(picture.className).toBe("plate");
    expect(picture.id).toBe("c0-m");
    expect(holder.textContent).toBe("");
  });

  it("shows without a type, described by the picture inside it", async () => {
    const holder = await show('<object data="lamp.gif"><img src="lamp.gif" alt="A lamp"/></object>');
    const pictures = holder.querySelectorAll("img");
    expect(pictures).toHaveLength(1);
    expect(pictures[0]!.getAttribute("alt")).toBe("A lamp");
  });

  it.each([
    ["a film", '<object data="clip.mp4" type="video/mp4"><p>A film</p></object>'],
    ["a missing picture", '<object data="gone.png" type="image/png"><p>A film</p></object>'],
    ["a picture on a website", '<object data="https://example.org/a.png"><p>A film</p></object>'],
    ["a script address", '<object data="javascript:alert(1)" type="image/png"><p>A film</p></object>'],
  ])("keeps only its inner content when it is %s", async (_, body) => {
    const asked = vi.spyOn(globalThis, "fetch");
    const holder = await show(body);
    expect(holder.innerHTML).toBe("<p>A film</p>");
    expect(asked.mock.calls.filter(([url]) => !String(url).startsWith("blob:"))).toEqual([]);
    asked.mockRestore();
  });
});

describe("an EPUB img with other sources", () => {
  it.each([
    ["a srcset", '<img src="lamp.gif" srcset="lamp.gif 1x, big.gif 2x" alt=""/>'],
    ["a picture around it", '<picture><source srcset="big.webp"/><img src="lamp.gif" alt=""/></picture>'],
  ])("shows its src with %s", async (_, body) => {
    const holder = await show(body);
    expect(await fileAt(holder.querySelector("img")!.getAttribute("src"))).toBe(LAMP);
    expect(holder.querySelector("[srcset]")).toBeNull();
  });
});
