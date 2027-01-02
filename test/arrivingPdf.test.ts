// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { openArrivingPdf } from "../src/book/open.ts";
import type { PagedBook } from "../src/book/types.ts";
import { setActiveLocale } from "../src/i18n/translate.ts";
import { fetchBook, startDownload, type DownloadProxy } from "../src/remote/fetchBook.ts";
import { largePdf, servePdf } from "./partsServer.ts";
import { prepareNodePdf } from "./pdfFile.ts";

const URL = "https://books.test/winter.pdf";

let pdf: Uint8Array<ArrayBuffer>;

beforeAll(async () => {
  await prepareNodePdf();
  pdf = await largePdf();
});

beforeEach(() => setActiveLocale("en"));
afterEach(() => vi.unstubAllGlobals());

const start = (url = URL, proxy?: DownloadProxy) => startDownload(url, () => undefined, proxy);

async function opening() {
  const { arrivingPdf, whole } = await start();
  let isOpen = false;
  const book = openArrivingPdf(arrivingPdf!, "winter.pdf").then((opened) => {
    isOpen = true;
    return opened as PagedBook;
  });
  return { book, whole, isOpen: () => isOpen };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

describe("a PDF from a server that sends parts", () => {
  it("shows its first page before the whole file has arrived", async () => {
    const server = servePdf(pdf);
    const { book } = await opening();
    const opened = await book;
    expect(opened.pageCount).toBe(3);
    expect(await opened.pageText(0)).toBe("The lantern burned.");
    await settle();
    expect(opened.toc).toEqual([]);
    expect(server.ranges.length).toBeGreaterThan(0);
  });

  it("has its contents and the whole file once everything has arrived", async () => {
    const server = servePdf(pdf);
    const { book, whole } = await opening();
    const opened = await book;
    server.sendRest();
    await opened.complete;
    expect(opened.toc).toEqual([{ label: "Winter", target: { unit: 2 }, children: [] }]);
    expect(new Uint8Array(await (await whole).arrayBuffer())).toEqual(pdf);
  });

  it("repairs broken text once the whole file has arrived", async () => {
    const server = servePdf(await largePdf("ryb·¯ sta¯ec mo¯e ryb·¯ sta¯ec mo¯e"));
    const { book } = await opening();
    const opened = await book;
    expect(await opened.pageText(0)).toBe("ryb·¯ sta¯ec mo¯e ryb·¯ sta¯ec mo¯e");
    expect(opened.textFix).toBeUndefined();
    server.sendRest();
    await opened.complete;
    expect(opened.textFix!.isEnabled()).toBe(true);
    expect(await opened.pageText(0)).toBe("rybář stařec moře rybář stařec moře");
  });

  it("reads a later page from a part", async () => {
    servePdf(pdf);
    const { book } = await opening();
    expect(await (await book).pageText(2)).toBe("The house slept.");
  });
});

describe("a server that only says it sends parts", () => {
  const refusals = {
    "an error": (body: Uint8Array<ArrayBuffer>) =>
      new Response(body, { status: 403, headers: { etag: '"1"' } }),
    "the whole file": () => new Response(pdf, { status: 200, headers: { etag: '"1"' } }),
    "a part of a newer file": (body: Uint8Array<ArrayBuffer>) =>
      new Response(body, { status: 206, headers: { etag: '"2"' } }),
    "another part": (body: Uint8Array<ArrayBuffer>) =>
      new Response(body, { status: 206, headers: { etag: '"1"', "content-range": "bytes 0-9/10" } }),
  };

  it.each(Object.entries(refusals))("is asked once when it answers with %s", async (_, part) => {
    const server = servePdf(pdf, { part });
    const { book, isOpen } = await opening();
    await settle();
    expect(isOpen()).toBe(false);
    server.sendRest();
    expect(await (await book).pageText(1)).toBe("The river froze.");
    expect(server.ranges).toHaveLength(1);
  });

  it("is not asked again after it refused", async () => {
    const server = servePdf(pdf, { part: refusals["the whole file"] });
    const { readPart } = (await start()).arrivingPdf!;
    const { signal } = new AbortController();
    expect(await readPart(0, 10, signal)).toBeNull();
    expect(await readPart(10, 20, signal)).toBeNull();
    expect(server.ranges).toEqual(["bytes=0-9"]);
  });

  it("does not matter when a part is cut short or lost", async () => {
    let asked = 0;
    const server = servePdf(pdf, {
      part: (body, headers) => {
        if (asked++ % 2) throw new TypeError("network error");
        return new Response(body.slice(5), { status: 206, headers });
      },
    });
    const { book, isOpen } = await opening();
    await settle();
    expect(isOpen()).toBe(false);
    server.sendRest();
    expect(await (await book).pageText(0)).toBe("The lantern burned.");
  });

  it("gives up on parts when the file has another size than it said", async () => {
    const server = servePdf(pdf, { headers: { "content-length": String(pdf.length + 1000) } });
    const { book, whole } = await opening();
    server.sendRest();
    expect(await book).toBeNull();
    expect((await whole).size).toBe(pdf.length);
  });
});

describe("a download that stays whole", () => {
  const plain: [string, Record<string, string>][] = [
    ["does not offer parts", { "accept-ranges": "none" }],
    ["packs the file", { "content-encoding": "gzip" }],
    ["sends a small file", { "content-length": "131072" }],
  ];

  it.each(plain)("when the server %s", async (_, headers) => {
    servePdf(pdf, { headers });
    expect((await start()).arrivingPdf).toBeNull();
  });

  it("when the book is not a PDF", async () => {
    servePdf(pdf, { headers: { "content-type": "application/epub+zip" } });
    expect((await start("https://books.test/winter.epub")).arrivingPdf).toBeNull();
  });

  it("when it goes through the proxy", async () => {
    servePdf(pdf);
    const serve = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string) => {
      if (url === URL) throw new TypeError("Failed to fetch");
      return serve(url);
    });
    expect((await start(URL, (url) => `/proxy?${url}`)).arrivingPdf).toBeNull();
  });

  it("when the whole file is asked for", async () => {
    const server = servePdf(pdf);
    const fetched = fetchBook(URL, () => undefined);
    await settle();
    server.sendRest();
    const { blob, name } = await fetched;
    expect(new Uint8Array(await blob.arrayBuffer())).toEqual(pdf);
    expect(name).toBe("winter.pdf");
    expect(server.ranges).toEqual([]);
  });
});
