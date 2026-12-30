import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import { placeKeeper } from "../src/library/placeKeeper.ts";
import { deleteBook, getEntry, saveBook, saveProgress } from "../src/library/store.ts";
import { emptyDatabases, fullDatabases } from "./memoryIdb.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);

const ID = "alice-epub-5";
const START = { unit: 10, progress: 0.25 };
const FAR = { unit: 200, progress: 0.5 };
const NEXT = { unit: 11, progress: 0 };

const refused = vi.fn();
const tab = () => placeKeeper(ID, START, refused);
const stored = async () => (await getEntry(ID))?.location;

beforeEach(async () => {
  refused.mockClear();
  emptyDatabases();
  const book = { title: "Alice", author: "", format: "epub" } as Book;
  await saveBook(new Blob(["alice"]), "alice.epub", book);
  await saveProgress(ID, START, 0.1);
});

describe("a book open in two tabs", () => {
  it("keeps the newer place and hands it to the older tab", async () => {
    const [old, recent] = [tab(), tab()];
    expect(await recent.save(FAR, 0.9)).toBeUndefined();
    expect(await old.save(NEXT, 0.1)).toEqual({ unit: 200, progress: 0.5 });
    expect(await stored()).toEqual({ unit: 200, progress: 0.5 });
    expect((await getEntry(ID))?.fraction).toBe(0.9);
  });

  it("saves again once the older tab went to the newer place", async () => {
    const [old, recent] = [tab(), tab()];
    await recent.save(FAR, 0.9);
    expect(await old.newer()).toEqual({ unit: 200, progress: 0.5 });
    expect(await old.newer()).toBeUndefined();
    expect(await old.save(NEXT, 0.1)).toBeUndefined();
    expect(await stored()).toEqual({ unit: 11, progress: 0 });
  });

  it("drops a place that was asked to be saved before the newer one was found", async () => {
    const [old, recent] = [tab(), tab()];
    await recent.save(FAR, 0.9);
    const found = old.newer();
    const late = old.save(NEXT, 0.1);
    expect(await found).toEqual({ unit: 200, progress: 0.5 });
    expect(await late).toBeUndefined();
    expect(await stored()).toEqual({ unit: 200, progress: 0.5 });
  });

  it("is not disturbed by a second tab that only opened the book", async () => {
    const [first, second] = [tab(), tab()];
    await second.save(START, 0.1);
    expect(await first.newer()).toBeUndefined();
    expect(await first.save(NEXT, 0.1)).toBeUndefined();
    expect(await stored()).toEqual({ unit: 11, progress: 0 });
  });
});

it("does not take its own quick saves for those of another tab", async () => {
  const only = tab();
  const answers = await Promise.all([only.save(NEXT, 0.1), only.save(FAR, 0.9)]);
  expect(answers).toEqual([undefined, undefined]);
  expect(await stored()).toEqual({ unit: 200, progress: 0.5 });
});

it("says once that the place was refused, and saves again when there is room", async () => {
  const only = tab();
  fullDatabases.add("pageturn-library");
  expect(await only.save(NEXT, 0.1)).toBeUndefined();
  await only.save(FAR, 0.9);
  expect(refused).toHaveBeenCalledTimes(1);
  fullDatabases.clear();
  expect(await only.save(FAR, 0.9)).toBeUndefined();
  expect(await stored()).toEqual({ unit: 200, progress: 0.5 });
});

it("saves nothing and says nothing for a book that is gone", async () => {
  const only = tab();
  await deleteBook(ID);
  expect(await only.save(NEXT, 0.1)).toBeUndefined();
  expect(await getEntry(ID)).toBeUndefined();
  expect(refused).not.toHaveBeenCalled();
});

it("finds a newer place again in a book that is cut into other parts here", async () => {
  const other = tab();
  const here = placeKeeper(ID, START, refused, 19, ({ fraction }) => ({ unit: 0, progress: fraction ?? 0 }));
  await other.save(FAR, 0.9);
  expect(await here.newer()).toEqual({ unit: 0, progress: 0.9 });
  expect(await here.newer()).toBeUndefined();
});
