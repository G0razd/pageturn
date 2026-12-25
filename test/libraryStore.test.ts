import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import {
  deleteBook,
  getEntry,
  listBooks,
  loadFile,
  markRemoved,
  purgeExpired,
  purgeRemoved,
  restoreBook,
  saveBook,
  saveProgress,
} from "../src/library/store.ts";

const { databases, during } = vi.hoisted(() => ({
  databases: new Map<string, Map<string, unknown>>(),
  during: { fileDeletion: async (): Promise<unknown> => undefined },
}));

vi.mock("idb-keyval", () => {
  type Records = Map<string, unknown>;
  type Store = ((mode: string, run: (store: unknown) => unknown) => Promise<unknown>) & { records: Records };
  const createStore = (name: string): Store => {
    const records: Records = new Map();
    databases.set(name, records);
    const run = async (_mode: string, use: (store: unknown) => unknown) => {
      let request: { result: unknown; onsuccess?: () => void } | undefined;
      await use({
        get: (id: string) => (request = { result: records.get(id) }),
        put: (value: unknown, id: string) => records.set(id, value),
        delete: (id: string) => records.delete(id),
      });
      request?.onsuccess?.();
    };
    return Object.assign(run, { records });
  };
  return {
    createStore,
    promisifyRequest: () => undefined,
    get: async (id: string, store: Store) => store.records.get(id),
    set: async (id: string, value: unknown, store: Store) => void store.records.set(id, value),
    values: async (store: Store) => [...store.records.values()],
    del: async (id: string, store: Store) => {
      store.records.delete(id);
      await during.fileDeletion();
    },
  };
});

const BOOK = { title: "Alice", author: "Carroll", format: "epub" } as Book;
const ID = "alice-epub-5";
const FILE = new Blob(["alice"]);
const REMOVED_AT = 1_000_000;

const storedFiles = () => [...databases.get("pageturn-files")!.keys()];
const shelf = async () => (await listBooks()).map((entry) => entry.id);

beforeEach(async () => {
  during.fileDeletion = async () => undefined;
  for (const records of databases.values()) records.clear();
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
    expect((await saveBook(FILE, "alice.epub", BOOK)).location).toEqual({ unit: 7, progress: 0.5 });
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
