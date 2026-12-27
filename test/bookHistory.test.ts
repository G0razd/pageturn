import { expect, it } from "vitest";
import { markFrom, readMark, wayOut } from "../src/library/bookHistory.ts";

const marked = (books: number, fromShelf: boolean) => ({ bookMark: { books, fromShelf } });

it.each([
  ["#/library", false, true],
  ["", true, true],
  ["#/", true, true],
  ["", false, false],
  ["#/home", true, false],
  ["#/convert", true, false],
  ["#/convert?to=txt", true, false],
])("marks a book opened from %j (returning: %s) as from the shelf: %s", (hash, returning, fromShelf) => {
  expect(markFrom(hash, null, returning)).toEqual({ books: 1, fromShelf });
});

it("counts the books opened over each other and remembers where the first came from", () => {
  expect(markFrom("#/read/a", marked(1, true), true)).toEqual({ books: 2, fromShelf: true });
  expect(markFrom("#/read/b", marked(2, false), true)).toEqual({ books: 3, fromShelf: false });
  expect(markFrom("#/read/a", null, true)).toEqual({ books: 2, fromShelf: false });
});

it.each([null, undefined, {}, { other: 1 }])(
  "reads the entry of a link or a bookmark (%j) as unmarked",
  (state) => {
    expect(readMark(state)).toEqual({ books: 1, fromShelf: false });
  },
);

it("goes back to the shelf, or turns the first book's entry into it", () => {
  expect(wayOut({ books: 1, fromShelf: true })).toEqual({ back: 1, replace: false });
  expect(wayOut({ books: 2, fromShelf: true })).toEqual({ back: 2, replace: false });
  expect(wayOut({ books: 1, fromShelf: false })).toEqual({ back: 0, replace: true });
  expect(wayOut({ books: 3, fromShelf: false })).toEqual({ back: 2, replace: true });
});
