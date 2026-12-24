// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { coverCandidate, markCoverPage, pageContent, sameBytes } from "../src/book/coverPage.ts";

const blobOf = (...bytes: number[]) =>
  ({ arrayBuffer: async () => new Uint8Array(bytes).buffer }) as unknown as Blob;

const PICTURES: Record<string, Blob> = { "blob:same": blobOf(7, 8, 9), "blob:other": blobOf(7, 8, 1) };

beforeEach(() => {
  vi.stubGlobal("fetch", async (url: string) => {
    if (!PICTURES[url]) throw new TypeError("Failed to fetch");
    return { blob: async () => PICTURES[url] };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const GUTENBERG_COVER = `
  <div class="x-ebookmaker-cover">
    <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 350 500">
      <title>Cover</title>
      <image width="350" height="500" xlink:href="blob:cover"/>
    </svg>
  </div>`;

const chapter = (html: string) => ({ html, text: "", title: "" });
const cover = () => blobOf(7, 8, 9);
const marks = (chapters: { repeatsCover?: boolean }[]) => chapters.map((item) => !!item.repeatsCover);

describe("pageContent", () => {
  it("reads the picture of a Gutenberg cover page and ignores its hidden title", () => {
    expect(pageContent(GUTENBERG_COVER)).toEqual({ hasText: false, pictures: ["blob:cover"] });
  });

  it("reads an img and visible text", () => {
    expect(pageContent('<p><img src="blob:a">Preface</p>')).toEqual({ hasText: true, pictures: ["blob:a"] });
  });
});

describe("coverCandidate", () => {
  const picture = { hasText: false, pictures: ["blob:a"] };
  const text = { hasText: true, pictures: [] };
  const empty = { hasText: false, pictures: [] };

  it("takes a lone picture on the first page with content", () => {
    expect(coverCandidate([picture, text])).toEqual({ unit: 0, src: "blob:a" });
    expect(coverCandidate([empty, picture, text])).toEqual({ unit: 1, src: "blob:a" });
  });

  it("keeps a first page with text or several pictures", () => {
    expect(coverCandidate([{ hasText: true, pictures: ["blob:a"] }, text])).toBeNull();
    expect(coverCandidate([{ hasText: false, pictures: ["blob:a", "blob:b"] }, text])).toBeNull();
    expect(coverCandidate([text, picture, text])).toBeNull();
  });

  it("keeps the picture when the book has nothing else", () => {
    expect(coverCandidate([picture])).toBeNull();
    expect(coverCandidate([picture, empty])).toBeNull();
  });
});

describe("sameBytes", () => {
  it("compares length and content", () => {
    expect(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(true);
    expect(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 3]))).toBe(false);
    expect(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))).toBe(false);
  });
});

describe("markCoverPage", () => {
  it("marks the page whose picture is the cover, under another address", async () => {
    const chapters = [chapter('<img src="blob:same">'), chapter("<p>One</p>")];
    expect(marks(await markCoverPage(chapters, cover()))).toEqual([true, false]);
  });

  it("keeps a frontispiece that is another picture", async () => {
    const chapters = [chapter('<img src="blob:other">'), chapter("<p>One</p>")];
    expect(marks(await markCoverPage(chapters, cover()))).toEqual([false, false]);
  });

  it("keeps every page without a cover or with a picture that cannot be read", async () => {
    const chapters = [chapter('<img src="blob:gone">'), chapter("<p>One</p>")];
    expect(marks(await markCoverPage(chapters, undefined))).toEqual([false, false]);
    expect(marks(await markCoverPage(chapters, cover()))).toEqual([false, false]);
  });
});
