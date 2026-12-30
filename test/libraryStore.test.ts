import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import {
  deleteBook,
  getEntry,
  listBooks,
  loadFile,
  markRemoved,
  placedAtOf,
  purgeExpired,
  purgeRemoved,
  restoreBook,
  saveBook,
  saveProgress,
  type LibraryEntry,
} from "../src/library/store.ts";
import {
  databases,
  during,
  emptyDatabases,
  fileWrites,
  fullDatabases,
  unreadableDatabases,
} from "./memoryIdb.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);

const BOOK = { title: "Alice", author: "Carroll", format: "epub" } as Book;
const ID = "alice-epub-5";
const FILE = new Blob(["alice"]);
const REMOVED_AT = 1_000_000;

const storedFiles = () => [...databases.get("pageturn-files")!.keys()];
const shelf = async () => (await listBooks()).map((entry) => entry.id);

beforeEach(async () => {
  emptyDatabases();
  await saveBook(FILE, "alice.epub", BOOK);
  await saveProgress(ID, { unit: 7, progress: 0.5 }, 0.4);
});

describe("removing a book", () => {
  it("takes it off the shelf and refuses to open it, but keeps the file", async () => {
    await markRemoved(ID, REMOVED_AT);
    expect(await shelf()).toEqual([]);
    expect(await loadFile(ID)).toBeUndefined();
    expect(storedFiles()).toEqual(["alice-epub-5"]);
  });

  it("brings it back with its file and reading place", async () => {
    await markRemoved(ID, REMOVED_AT);
    await restoreBook(ID);
    expect(await shelf()).toEqual(["alice-epub-5"]);
    expect(await loadFile(ID)).toBe(FILE);
    expect((await getEntry(ID))?.location).toEqual({ unit: 7, progress: 0.5 });
    expect((await getEntry(ID))?.fraction).toBe(0.4);
  });

  it("deletes the file and the entry for good", async () => {
    await markRemoved(ID, REMOVED_AT);
    await purgeRemoved(ID, REMOVED_AT);
    expect(storedFiles()).toEqual([]);
    expect(await getEntry(ID)).toBeUndefined();
  });

  it("never deletes a book that was brought back", async () => {
    await markRemoved(ID, REMOVED_AT);
    await restoreBook(ID);
    await purgeRemoved(ID, REMOVED_AT);
    expect(await loadFile(ID)).toBe(FILE);
  });

  it("brings it back when the same file is opened again", async () => {
    await markRemoved(ID, REMOVED_AT);
    expect((await saveBook(FILE, "alice.epub", BOOK)).entry.location).toEqual({ unit: 7, progress: 0.5 });
    await purgeRemoved(ID, REMOVED_AT);
    expect(await shelf()).toEqual(["alice-epub-5"]);
  });

  it("keeps a book that is opened again while its file is being deleted", async () => {
    await markRemoved(ID, REMOVED_AT);
    during.fileDeletion = () => saveBook(FILE, "alice.epub", BOOK);
    await purgeRemoved(ID, REMOVED_AT);
    expect((await getEntry(ID))?.location).toEqual({ unit: 7, progress: 0.5 });
    expect(await loadFile(ID)).toBe(FILE);
  });

  it("keeps a book that was brought back just before it is opened again", async () => {
    await markRemoved(ID, REMOVED_AT);
    await Promise.all([saveBook(FILE, "alice.epub", BOOK), purgeRemoved(ID, REMOVED_AT)]);
    expect(await shelf()).toEqual(["alice-epub-5"]);
    expect(storedFiles()).toEqual(["alice-epub-5"]);
  });

  it("leaves a newer removal its own time", async () => {
    await markRemoved(ID, REMOVED_AT);
    await markRemoved(ID, REMOVED_AT + 7000);
    await purgeRemoved(ID, REMOVED_AT);
    expect(storedFiles()).toEqual(["alice-epub-5"]);
    await restoreBook(ID);
    expect(await shelf()).toEqual(["alice-epub-5"]);
  });

  it("can be deleted without a mark", async () => {
    await deleteBook(ID);
    expect(storedFiles()).toEqual([]);
    expect(await getEntry(ID)).toBeUndefined();
  });

  it("creates nothing for a book that is already gone", async () => {
    await restoreBook("gone");
    await markRemoved("gone", REMOVED_AT);
    expect(await getEntry("gone")).toBeUndefined();
  });
});

describe("saving a book when the storage is full", () => {
  const save = (name = "alice.epub") => saveBook(FILE, name, BOOK);

  it("keeps a known book with its place and does not write its file again", async () => {
    fullDatabases.add("pageturn-library").add("pageturn-files");
    const { entry, kept } = await save();
    expect(entry.location).toEqual({ unit: 7, progress: 0.5 });
    expect(kept).toBe(true);
    expect(fileWrites).toEqual(["alice-epub-5"]);
  });

  it("does not keep a new book whose file does not fit", async () => {
    fullDatabases.add("pageturn-files");
    expect((await save("bob.epub")).kept).toBe(false);
    expect(await shelf()).toEqual(["alice-epub-5"]);
  });

  it("leaves no file behind when only the shelf entry does not fit", async () => {
    fullDatabases.add("pageturn-library");
    expect((await save("bob.epub")).kept).toBe(false);
    expect(storedFiles()).toEqual(["alice-epub-5"]);
  });

  it("deletes no file of a book that another tab put on the shelf meanwhile", async () => {
    const shelved = { id: "bob-epub-5", name: "bob.epub" };
    during.fileWrite = () => {
      databases.get("pageturn-library")!.set("bob-epub-5", shelved);
      fullDatabases.add("pageturn-library");
    };
    expect((await save("bob.epub")).entry.id).toBe("bob-epub-5");
    expect(storedFiles()).toEqual(["alice-epub-5", "bob-epub-5"]);
  });

  it("deletes no file that was stored before it", async () => {
    databases.get("pageturn-library")!.clear();
    fullDatabases.add("pageturn-library");
    expect((await save()).kept).toBe(false);
    expect(storedFiles()).toEqual(["alice-epub-5"]);
  });

  it("does not call a changed file of the same size kept when it does not fit", async () => {
    fullDatabases.add("pageturn-files");
    expect((await saveBook(new Blob(["alicE"]), "alice.epub", BOOK)).kept).toBe(false);
    expect(await loadFile(ID)).toBe(FILE);
  });

  it("does not call a removed book kept when it cannot be brought back", async () => {
    await markRemoved(ID, REMOVED_AT);
    fullDatabases.add("pageturn-library");
    const { entry, kept } = await save();
    expect(entry.location).toEqual({ unit: 7, progress: 0.5 });
    expect(kept).toBe(false);
  });

  it("does not call a book kept whose file is gone and does not fit", async () => {
    databases.get("pageturn-files")!.clear();
    fullDatabases.add("pageturn-files");
    expect((await save()).kept).toBe(false);
  });
});

describe("saving a book that is already stored", () => {
  it("stores a changed file of the same size", async () => {
    const changed = new Blob(["alicE"]);
    expect((await saveBook(changed, "alice.epub", BOOK)).kept).toBe(true);
    expect(await loadFile(ID)).toBe(changed);
  });

  it("leaves the saved place alone when the shelf cannot be read", async () => {
    unreadableDatabases.add("pageturn-library");
    expect((await saveBook(FILE, "alice.epub", BOOK)).kept).toBe(false);
    unreadableDatabases.clear();
    expect((await getEntry(ID))?.location).toEqual({ unit: 7, progress: 0.5 });
  });
});

describe("the sweep at the start of the app", () => {
  it("finishes a removal that a closed page left behind", async () => {
    await markRemoved(ID, REMOVED_AT);
    await purgeExpired(REMOVED_AT + 8000);
    expect(storedFiles()).toEqual([]);
    expect(await getEntry(ID)).toBeUndefined();
  });

  it("leaves a removal that can still be undone in another tab", async () => {
    await markRemoved(ID, REMOVED_AT);
    await purgeExpired(REMOVED_AT + 7999);
    expect(storedFiles()).toEqual(["alice-epub-5"]);
  });

  it("finishes a removal dated in the future by a clock that was set back", async () => {
    await markRemoved(ID, REMOVED_AT);
    await purgeExpired(REMOVED_AT - 60_000);
    expect(storedFiles()).toEqual([]);
  });

  it("leaves books on the shelf alone", async () => {
    await purgeExpired(Date.now() + 60_000);
    expect(await shelf()).toEqual(["alice-epub-5"]);
    expect(storedFiles()).toEqual(["alice-epub-5"]);
  });
});

describe("the time of a reading place", () => {
  const placedAt = async () => (await getEntry(ID))?.placedAt;

  beforeEach(() => vi.useFakeTimers({ now: 5_000_000_000_000 }));
  afterEach(() => vi.useRealTimers());

  it("is the time of the reader's move, not of opening the book", async () => {
    await saveProgress(ID, { unit: 8, progress: 0 }, 0.5, { unit: 7, progress: 0.5 });
    vi.setSystemTime(5_000_000_009_000);
    await saveBook(FILE, "alice.epub", BOOK);
    await saveProgress(ID, { unit: 8, progress: 0.1 }, 0.5, { unit: 8, progress: 0 }, 19, false);
    expect(await placedAt()).toBe(5_000_000_000_000);
    expect((await getEntry(ID))?.openedAt).toBe(5_000_000_009_000);
  });

  it("of an older version is the last opening, unless the book was left at its start", () => {
    const entry = { location: { unit: 0, progress: 0 }, openedAt: 7 } as LibraryEntry;
    expect(placedAtOf({ ...entry, fraction: 0.1 })).toBe(7);
    expect(placedAtOf({ ...entry, fraction: 0 })).toBe(0);
  });

  it("is none for a book that was only opened", async () => {
    await deleteBook(ID);
    await saveBook(FILE, "alice.epub", BOOK);
    await saveProgress(ID, { unit: 0, progress: 0 }, 0, undefined, 19, false);
    expect(await placedAt()).toBe(0);
  });
});
