import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import { placeInBook } from "../src/library/placeInBook.ts";
import { placeKeeper } from "../src/library/placeKeeper.ts";
import { getEntry, saveBook } from "../src/library/store.ts";
import { emptyDatabases } from "./memoryIdb.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);

const chapter = (length: number) => ({ html: "", text: "a".repeat(length), title: "" });
const BOOK = {
  kind: "reflow",
  title: "Alice",
  author: "",
  format: "epub",
  chapters: [chapter(99), chapter(299), chapter(599)],
} as unknown as Book;
const SAVED = { unit: 9, progress: 0.2 };

describe("placeInBook", () => {
  it("keeps the exact place while the book is cut the same way", () => {
    expect(placeInBook(BOOK, { location: SAVED, fraction: 0.25, units: 3 })).toEqual(SAVED);
  });

  it("keeps the place of a book saved before the parts were counted", () => {
    expect(placeInBook(BOOK, { location: SAVED, fraction: 0.25 })).toEqual(SAVED);
  });

  it("finds the place by the share read once the book is cut differently", () => {
    expect(placeInBook(BOOK, { location: SAVED, fraction: 0.25, units: 12 })).toEqual({
      unit: 1,
      progress: 0.5,
    });
    expect(placeInBook(BOOK, { location: SAVED, fraction: 1, units: 12 })).toEqual({ unit: 2, progress: 1 });
  });

  it("leaves the page of a PDF alone", () => {
    const pdf = { kind: "paged", format: "pdf", pageCount: 40 } as Book;
    expect(placeInBook(pdf, { location: SAVED, fraction: 0.5, units: 39 })).toEqual(SAVED);
  });
});

describe("the number of parts", () => {
  beforeEach(emptyDatabases);

  it("is saved with the place and kept when the book is opened again", async () => {
    const file = new Blob(["alice"]);
    const { entry } = await saveBook(file, "alice.epub", BOOK);
    await placeKeeper(entry.id, undefined, () => undefined, 3).save({ unit: 1, progress: 0 }, 0.1);
    expect((await getEntry(entry.id))?.units).toBe(3);
    expect((await saveBook(file, "alice.epub", BOOK)).entry.units).toBe(3);
  });
});
