import { describe, expect, it } from "vitest";
import type { Book } from "../src/book/types.ts";
import { exportFileName, exportFormats } from "../src/export/formats.ts";

describe("exportFileName", () => {
  it("keeps Unicode letters and spaces", () => {
    expect(exportFileName("Komu zvoní hrana", "epub")).toBe("Komu zvoní hrana.epub");
  });

  it("strips characters that are not allowed in file names", () => {
    expect(exportFileName('a\\b/c:d*e?f"g<h>i|j', "txt")).toBe("abcdefghij.txt");
  });

  it("falls back to book when nothing is left", () => {
    expect(exportFileName("  ?*  ", "md")).toBe("book.md");
    expect(exportFileName("", "md")).toBe("book.md");
  });

  it("does not end the name with a dot", () => {
    expect(exportFileName("Title...", "txt")).toBe("Title.txt");
  });
});

describe("exportFormats", () => {
  const reflow = { kind: "reflow", format: "epub" } as Book;
  const pdf = { kind: "paged", format: "pdf" } as Book;
  const djvu = { kind: "paged", format: "djvu" } as Book;

  it("offers print for reflow books", () => {
    expect(exportFormats(reflow)).toEqual(["copy", "txt", "md", "html", "epub", "pdf-print"]);
  });

  it("offers the original download for pdf and print for djvu", () => {
    expect(exportFormats(pdf)).toEqual(["copy", "txt", "md", "html", "epub", "pdf-original"]);
    expect(exportFormats(djvu)).toEqual(["copy", "txt", "md", "html", "epub", "pdf-print"]);
  });
});
