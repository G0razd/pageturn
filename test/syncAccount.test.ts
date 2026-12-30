import { describe, expect, it } from "vitest";
import type { LibraryEntry } from "../src/library/store.ts";
import {
  afterAnswer,
  booksElsewhere,
  changesOf,
  newAccount,
  withShelf,
  type Account,
} from "../src/sync/account.ts";
import { bookOf, withPlaceOf, type SyncedBook } from "../src/sync/book.ts";

const ENTRY: LibraryEntry = {
  id: "alice",
  name: "alice.epub",
  title: "Alice",
  author: "Carroll",
  format: "epub",
  size: 5,
  addedAt: 1000,
  openedAt: 5000,
  location: { unit: 3, progress: 0.5 },
  fraction: 0.2,
  units: 19,
  placedAt: 4000,
};

const BOOK: SyncedBook = {
  mark: "m-alice",
  title: "Alice",
  author: "Carroll",
  name: "alice.epub",
  format: "epub",
  size: 5,
  addedAt: 1000,
  openedAt: 5000,
  place: { unit: 3, progress: 0.5, fraction: 0.2, units: 19, placedAt: 4000 },
  removedAt: null,
};

const account = (change: Partial<Account> = {}): Account => ({
  ...newAccount({ token: "t", markKey: "k", email: "a@b.cz" }),
  marks: { alice: "m-alice" },
  books: { "m-alice": BOOK },
  ...change,
});

const placed = (placedAt: number): SyncedBook => ({
  ...BOOK,
  openedAt: 9000,
  place: { unit: 8, progress: 0.1, fraction: 0.6, units: 19, placedAt },
});

describe("what is sent", () => {
  it("is the title, the times and the place, never the cover, the link or the shelf id", () => {
    const entry = { ...ENTRY, cover: "data:", sourceUrl: "https://example.com/?token=1" };
    expect(changesOf(account({ books: {} }), [entry])).toEqual([BOOK]);
  });

  it("is nothing when the server already has it all", () => {
    expect(changesOf(account(), [ENTRY])).toEqual([]);
  });

  it("is nothing for a book that can still be brought back", () => {
    expect(changesOf(account({ books: {} }), [{ ...ENTRY, removedAt: 6000 }])).toEqual([]);
  });

  it("has no place for a book that was only opened", () => {
    expect(bookOf({ ...ENTRY, placedAt: 0 }, "m-alice", 0).place).toBeNull();
  });

  it("uses the day of opening for a place saved before places had a time", () => {
    expect(bookOf({ ...ENTRY, placedAt: undefined }, "m-alice", 0).place?.placedAt).toBe(5000);
  });

  it("never holds a number the server refuses", () => {
    const broken = { ...ENTRY, location: { unit: 3, progress: NaN }, fraction: 1.5 };
    expect(bookOf(broken, "m-alice", 0).place).toEqual({
      unit: 3,
      progress: 0,
      fraction: 1,
      units: 19,
      placedAt: 4000,
    });
  });

  it("is moved to the time of the server when the clock of the device is wrong", () => {
    const [sent] = changesOf(account({ books: {}, clock: 600_000 }), [ENTRY]);
    expect(sent).toMatchObject({ addedAt: 601_000, openedAt: 605_000, place: { placedAt: 604_000 } });
  });

  it("keeps the newer place of another device while it reports a later opening", () => {
    const [sent] = changesOf(account({ books: { "m-alice": { ...placed(8000), openedAt: 4500 } } }), [ENTRY]);
    expect(sent).toMatchObject({ openedAt: 5000, place: { unit: 8, placedAt: 8000 } });
  });
});

describe("a book that left the shelf", () => {
  it("is sent as removed at the time it was missed, without its title", () => {
    const next = withShelf(account(), [], 7000);
    expect(next.marks).toEqual({});
    expect(changesOf(next, [])).toEqual([
      { ...BOOK, title: "", author: "", name: "", place: null, removedAt: 7000 },
    ]);
  });

  it("is removed at the time it was last seen, not when that was noticed", () => {
    const seen = withShelf(account(), [ENTRY], 7000);
    expect(withShelf(seen, [], 90_000).removals).toEqual({ "m-alice": 7000 });
    const leaving = withShelf(seen, [{ ...ENTRY, removedAt: 8000 }], 8500);
    expect(withShelf(leaving, [], 90_000).removals).toEqual({ "m-alice": 8000 });
  });

  it("is removed at the time of the server when the clock of the device is wrong", () => {
    const next = withShelf(account({ clock: 600_000 }), [], 7000);
    expect(changesOf(next, [])[0]?.removedAt).toBe(607_000);
  });

  it("keeps the first time when it is missed again", () => {
    const next = withShelf(withShelf(account(), [], 7000), [], 9000);
    expect(next.removals).toEqual({ "m-alice": 7000 });
  });

  it("is not removed while the same file is on the shelf under another name", () => {
    const twice = account({ marks: { alice: "m-alice", copy: "m-alice" } });
    expect(withShelf(twice, [{ ...ENTRY, id: "copy" }], 7000).removals).toEqual({});
  });

  it("is not reported when another device opened it later", () => {
    const next = withShelf(account({ books: { "m-alice": { ...BOOK, openedAt: 8000 } } }), [], 7000);
    expect(changesOf(next, [])).toEqual([]);
  });

  it("stays on this shelf when it was another device that removed it", () => {
    const removed = { ...BOOK, title: "", author: "", name: "", place: null, removedAt: 6000 };
    expect(changesOf(account({ books: { "m-alice": removed } }), [ENTRY])).toEqual([]);
    expect(withPlaceOf(ENTRY, removed, 0)).toBeNull();
  });
});

describe("the place from another device", () => {
  it("is taken when it is newer", () => {
    expect(withPlaceOf(ENTRY, placed(8000), 0)).toEqual({
      ...ENTRY,
      location: { unit: 8, progress: 0.1 },
      fraction: 0.6,
      units: 19,
      placedAt: 8000,
      openedAt: 9000,
    });
  });

  it("is left alone when it is older or the same", () => {
    expect(withPlaceOf(ENTRY, placed(3999), 0)).toBeNull();
    expect(withPlaceOf(ENTRY, placed(4000), 0)).toBeNull();
  });

  it("is compared by the clock of this device", () => {
    expect(withPlaceOf(ENTRY, placed(603_000), 600_000)).toBeNull();
    expect(withPlaceOf(ENTRY, placed(605_000), 600_000)?.placedAt).toBe(5000);
  });
});

describe("the answer of the server", () => {
  const answer = (now: number) => afterAnswer(account(), { cursor: 7, now, books: [placed(8000)] }, 1000);

  it("moves the cursor and replaces the changed books", () => {
    expect(answer(1000)).toMatchObject({ cursor: 7, syncedAt: 1000, books: { "m-alice": placed(8000) } });
  });

  it("changes the clock only from two minutes up", () => {
    expect(answer(120_999).clock).toBe(0);
    expect(answer(121_000).clock).toBe(120_000);
  });
});

it("lists books of other devices, the last opened first, without removed ones", () => {
  const book = (mark: string, openedAt: number, removedAt: number | null = null) => ({
    ...BOOK,
    mark,
    openedAt,
    removedAt,
  });
  const books = { "m-alice": BOOK, a: book("a", 1), b: book("b", 2), c: book("c", 3, 3), d: book("d", 4) };
  expect(booksElsewhere(account({ books, removals: { d: 9 } })).map(({ mark }) => mark)).toEqual(["b", "a"]);
});
