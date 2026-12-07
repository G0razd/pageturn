import { describe, expect, it } from "vitest";
import { detectFormat } from "../src/book/open.ts";

const withMagic = (offset: number, magic: string) => {
  const bytes = new Uint8Array(80);
  bytes.set(
    Array.from(magic, (char) => char.charCodeAt(0)),
    offset,
  );
  return new Blob([bytes]);
};

describe("detectFormat", () => {
  it("recognises a PDF by its header", async () => {
    expect(await detectFormat(withMagic(0, "%PDF-1.7"), "x.bin")).toBe("pdf");
  });

  it("recognises MOBI and AZW3 by the BOOKMOBI magic", async () => {
    expect(await detectFormat(withMagic(60, "BOOKMOBI"), "Book.MOBI")).toBe("mobi");
    expect(await detectFormat(withMagic(60, "BOOKMOBI"), "book.azw3")).toBe("azw3");
  });

  it("rejects anything else", async () => {
    expect(await detectFormat(withMagic(0, "PK"), "book.epub")).toBeNull();
  });
});
