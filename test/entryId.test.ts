import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import { entryId } from "../src/library/entryId.ts";
import { getEntry, listBooks, saveBook, saveProgress } from "../src/library/store.ts";
import { databases, emptyDatabases } from "./memoryIdb.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);

const WAR = { title: "Война", author: "", format: "epub" } as Book;
const BOOK = { title: "Книга", author: "", format: "epub" } as Book;
const PLACE = { unit: 7, progress: 0.5 };

function storeUnderOldId(name: string) {
  const entry = { id: "epub-5", name, title: "Война", author: "", format: "epub", size: 5 };
  databases.get("pageturn-library")!.set("epub-5", { ...entry, addedAt: 1, openedAt: 1, location: PLACE });
  databases.get("pageturn-files")!.set("epub-5", new Blob(["first"]));
}

beforeEach(emptyDatabases);

describe("the id of a book", () => {
  it("stays what it was for a name in plain Latin letters", () => {
    expect(entryId("Alice's Adventures (1865).epub", 46_656)).toBe("alice-s-adventures-1865-epub-1000");
    expect(entryId("Alice — part 1.epub", 5)).toBe("alice-part-1-epub-5");
  });

  it("tells names in another script apart", () => {
    const ids = ["война.epub", "книга.epub", "本.epub", "книга २.epub", "книга ३.epub"].map((name) =>
      entryId(name, 5),
    );
    expect(new Set(ids).size).toBe(5);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it("is the same however the accents are written", () => {
    const name = "Žluť.epub";
    expect(name.normalize("NFD")).not.toBe(name.normalize("NFC"));
    expect(entryId(name.normalize("NFD"), 5).split("-")[0]).toBe(
      entryId(name.normalize("NFC"), 5).split("-")[0],
    );
  });
});

describe("two books named in another script with the same size", () => {
  it("both stay on the shelf, each with its place", async () => {
    const first = (await saveBook(new Blob(["first"]), "война.epub", WAR)).entry;
    await saveProgress(first.id, PLACE, 0.4);
    const second = (await saveBook(new Blob(["other"]), "книга.epub", BOOK)).entry;
    expect(second.location).toBeUndefined();
    expect((await listBooks()).map(({ title }) => title).sort()).toEqual(["Война", "Книга"]);
    expect((await getEntry(first.id))?.location).toEqual({ unit: 7, progress: 0.5 });
  });

  it("finds a book kept under its old id", async () => {
    storeUnderOldId("война.epub");
    const { entry } = await saveBook(new Blob(["first"]), "война.epub", WAR);
    expect(entry.id).toBe("epub-5");
    expect(entry.location).toEqual({ unit: 7, progress: 0.5 });
    expect(await listBooks()).toHaveLength(1);
  });

  it("does not take another book's old id", async () => {
    storeUnderOldId("война.epub");
    const { entry } = await saveBook(new Blob(["other"]), "книга.epub", BOOK);
    expect(entry.location).toBeUndefined();
    expect(await listBooks()).toHaveLength(2);
  });
});
