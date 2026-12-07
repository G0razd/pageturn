import { describe, expect, it } from "vitest";
import {
  bookCountLabel,
  continueReading,
  coverBackground,
  coverHue,
  filterBooks,
  filterByFormat,
  formatCounts,
  isLibraryRoute,
  parsePreferences,
  progressPercent,
  sortBooks,
} from "../src/library/shelf.ts";
import type { LibraryEntry } from "../src/library/store.ts";

const entry = (id: string, fields: Partial<LibraryEntry>): LibraryEntry => ({
  id,
  name: `${id}.epub`,
  title: id,
  author: "",
  format: "epub",
  size: 1,
  addedAt: 0,
  openedAt: 0,
  ...fields,
});

const BOOKS = [
  entry("Zebra", { author: "Ann", openedAt: 10, fraction: 0.5 }),
  entry("émile", { author: "Zed", openedAt: 30, fraction: 1 }),
  entry("Apple", { openedAt: 20, fraction: 0.8 }),
  entry("Mango", { author: "Bob", openedAt: 5 }),
];

const ids = (books: LibraryEntry[]) => books.map((book) => book.id);

describe("progressPercent", () => {
  it("rounds and clamps the stored fraction", () => {
    expect(progressPercent({ fraction: 0.456 })).toBe(46);
    expect(progressPercent({ fraction: 7 })).toBe(100);
    expect(progressPercent({ fraction: -1 })).toBe(0);
    expect(progressPercent({})).toBe(0);
  });
});

describe("coverHue", () => {
  it("is deterministic and derived from the title", () => {
    expect(coverHue("Alice")).toBe(coverHue("Alice"));
    expect(coverHue("Alice")).toBe(88);
    expect(coverHue("Bob")).toBe(5);
  });

  it("builds a gradient from the hue", () => {
    expect(coverBackground("Bob")).toBe("linear-gradient(160deg, hsl(5 42% 36%), hsl(29 48% 20%))");
  });
});

describe("filterBooks", () => {
  it("matches title or author, ignoring case and accents", () => {
    expect(ids(filterBooks(BOOKS, "EMILE"))).toEqual(["émile"]);
    expect(ids(filterBooks(BOOKS, " bob "))).toEqual(["Mango"]);
    expect(ids(filterBooks(BOOKS, "zed"))).toEqual(["émile"]);
  });

  it("returns every book for a blank query", () => {
    expect(filterBooks(BOOKS, "  ")).toBe(BOOKS);
  });
});

describe("sortBooks", () => {
  it("sorts by recent opening", () => {
    expect(ids(sortBooks(BOOKS, "recent"))).toEqual(["émile", "Apple", "Zebra", "Mango"]);
  });

  it("sorts by title without regard to accents", () => {
    expect(ids(sortBooks(BOOKS, "title"))).toEqual(["Apple", "émile", "Mango", "Zebra"]);
  });

  it("sorts by author with unknown authors last", () => {
    expect(ids(sortBooks(BOOKS, "author"))).toEqual(["Zebra", "Mango", "émile", "Apple"]);
  });

  it("sorts by progress, highest first", () => {
    expect(ids(sortBooks(BOOKS, "progress"))).toEqual(["émile", "Apple", "Zebra", "Mango"]);
  });

  it("does not change the input order", () => {
    sortBooks(BOOKS, "title");
    expect(ids(BOOKS)).toEqual(["Zebra", "émile", "Apple", "Mango"]);
  });
});

describe("continueReading", () => {
  it("lists the latest unfinished books up to the limit", () => {
    expect(ids(continueReading(BOOKS, 2))).toEqual(["Apple", "Zebra"]);
  });
});

describe("parsePreferences", () => {
  it("restores a valid choice", () => {
    expect(parsePreferences('{"sort":"title","layout":"list"}')).toEqual({ sort: "title", layout: "list" });
  });

  it("falls back to the defaults for anything else", () => {
    expect(parsePreferences(null)).toEqual({ sort: "recent", layout: "grid" });
    expect(parsePreferences("not json")).toEqual({ sort: "recent", layout: "grid" });
    expect(parsePreferences('{"sort":"size","layout":"wall"}')).toEqual({ sort: "recent", layout: "grid" });
  });
});

describe("formats", () => {
  const MIXED = [
    entry("a", { format: "pdf" }),
    entry("b", { format: "epub" }),
    entry("c", { format: "pdf" }),
    entry("d", { format: "mobi" }),
  ];

  it("counts the formats present, most books first then by name", () => {
    expect(formatCounts(MIXED)).toEqual([
      { format: "pdf", count: 2 },
      { format: "epub", count: 1 },
      { format: "mobi", count: 1 },
    ]);
  });

  it("filters by one format, or keeps all for none", () => {
    expect(ids(filterByFormat(MIXED, "pdf"))).toEqual(["a", "c"]);
    expect(filterByFormat(MIXED, null)).toBe(MIXED);
  });
});

describe("bookCountLabel", () => {
  it("pluralises", () => {
    expect(bookCountLabel(1)).toBe("1 book");
    expect(bookCountLabel(12)).toBe("12 books");
    expect(bookCountLabel(0)).toBe("0 books");
  });
});

describe("isLibraryRoute", () => {
  it("matches only the library hash", () => {
    expect(isLibraryRoute("#/library")).toBe(true);
    expect(isLibraryRoute("#/")).toBe(false);
    expect(isLibraryRoute("#/read/library")).toBe(false);
  });
});
