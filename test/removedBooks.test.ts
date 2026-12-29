import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../api/fetch.ts";
import { booksIn, CATALOG_LANGUAGES } from "../src/catalog/freeBooks.ts";
import { isRemovedBook } from "../src/remote/removedBooks.ts";

afterEach(() => vi.unstubAllGlobals());

const removed = (url: string) => isRemovedBook(new URL(url));
const proxied = (url: string) =>
  handler(new Request(`https://pageturn.test/api/fetch?url=${encodeURIComponent(url)}`));

describe("isRemovedBook", () => {
  it("knows every book taken off the shelf", () => {
    for (const id of [22555, 29592, 31617, 31757, 34225, 35327, 36459, 47754, 52894, 61851])
      expect(removed(`https://www.gutenberg.org/cache/epub/${id}/pg${id}-images-3.epub`), `${id}`).toBe(true);
  });

  it("knows the other addresses of the same book", () => {
    for (const url of [
      "https://www.gutenberg.org/ebooks/47754.epub3.images",
      "http://gutenberg.org./ebooks/47754.epub.noimages",
      "https://aleph.gutenberg.org/4/7/7/5/47754/47754-h.zip",
      "https://gutenberg.pglaf.org/cache/epub/47754/pg47754.epub",
      "https://www.gutenberg.org/ebooks/%34775%34.epub.images",
      "https://www.gutenberg.org/ebooks/%34775%34.epub.images/%FF",
    ])
      expect(removed(url), url).toBe(true);
  });

  it("leaves other books and other hosts alone", () => {
    for (const url of [
      "https://www.gutenberg.org/cache/epub/147754/pg147754-images-3.epub",
      "https://www.gutenberg.org/cache/epub/1661/pg1661-images-3.epub",
      "https://www.gutenberg.org/%zz/1661.epub",
      "https://notgutenberg.org/ebooks/47754.epub",
    ])
      expect(removed(url), url).toBe(false);
  });

  it("covers no book that is still on the shelf", () => {
    const books = CATALOG_LANGUAGES.flatMap((language) => booksIn(language));
    expect(books.length).toBeGreaterThan(40);
    expect(books.filter((book) => removed(book.url))).toEqual([]);
  });
});

describe("the proxy", () => {
  it("answers 410 for a removed book without downloading it", async () => {
    const download = vi.fn(async () => new Response("body"));
    vi.stubGlobal("fetch", download);
    const response = await proxied("https://www.gutenberg.org/cache/epub/47754/pg47754-images-3.epub");
    expect(response.status).toBe(410);
    expect(download).not.toHaveBeenCalled();
  });

  it("does not follow a redirect to a removed book", async () => {
    const download = vi.fn(async () =>
      download.mock.calls.length === 1
        ? new Response(null, {
            status: 302,
            headers: { location: "https://www.gutenberg.org/ebooks/47754.epub.images" },
          })
        : new Response("body"),
    );
    vi.stubGlobal("fetch", download);
    const response = await proxied("https://short.test/a");
    expect(response.status).toBe(410);
    expect(download).toHaveBeenCalledTimes(1);
  });
});
