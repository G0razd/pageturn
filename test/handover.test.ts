import { beforeEach, describe, expect, it, vi } from "vitest";
import { bringBooks } from "../src/handover/bringBooks.ts";
import { collectLibrary } from "../src/handover/collect.ts";
import { isPack, readPack, writePack } from "../src/handover/pack.ts";
import type { Book } from "../src/book/types.ts";
import {
  getEntry,
  listBooks,
  loadFile,
  saveBook,
  saveProgress,
  type LibraryEntry,
} from "../src/library/store.ts";
import type { TextRuleSet } from "../src/textRules/rules.ts";
import { databases, during, emptyDatabases, fullDatabases } from "./memoryIdb.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);

const idOf = (letter: string) => `${letter}-epub-5`;

const entry = (id: string, more: Partial<LibraryEntry> = {}): LibraryEntry => ({
  id: idOf(id),
  name: `${id}.epub`,
  title: id.toUpperCase(),
  author: "",
  format: "epub",
  size: 5,
  addedAt: 1,
  openedAt: 10,
  ...more,
});

const book = (id: string, text: string, more?: Partial<LibraryEntry>) => ({
  entry: entry(id, more),
  file: new Blob([text]),
});

const RULES = { id: "r1", name: "Quotes" } as TextRuleSet;

const pack = (books: ReturnType<typeof book>[], settings: Record<string, string> = {}) =>
  writePack({ books, missing: [], settings, ruleSets: [] });

const text = async (id: string) => (await loadFile(idOf(id)))?.text();
const shelf = async () => (await listBooks()).map(({ id }) => id).sort();
const ignore = () => undefined;

const settings = new Map<string, string>();

beforeEach(() => {
  emptyDatabases();
  settings.clear();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => settings.get(key) ?? null,
    setItem: (key: string, value: string) => void settings.set(key, value),
  });
});

describe("the whole way from the web app to the app", () => {
  it("carries books, places, settings and text rules", async () => {
    const place = { unit: 3, progress: 0.25 };
    databases.get("pageturn-library")!.set("a-epub-5", entry("a", { location: place, fraction: 0.4 }));
    databases.get("pageturn-files")!.set("a-epub-5", new Blob(["alice"]));
    databases.get("pageturn-text-rules")!.set("r1", RULES);
    settings.set("pageturn-settings", '{"theme":"night"}').set("pageturn-returning", "1");
    const sent = writePack(await collectLibrary());
    emptyDatabases();
    settings.clear();

    expect(await bringBooks(sent, ignore)).toEqual({ brought: 1, behind: [], settingsChanged: true });
    expect(await text("a")).toBe("alice");
    expect(await getEntry("a-epub-5")).toMatchObject({
      location: { unit: 3, progress: 0.25 },
      fraction: 0.4,
    });
    expect(databases.get("pageturn-text-rules")!.get("r1")).toEqual({ id: "r1", name: "Quotes" });
    expect([...settings]).toEqual([["pageturn-settings", '{"theme":"night"}']]);
  });

  it("names a book whose file the browser has lost", async () => {
    databases.get("pageturn-library")!.set("a-epub-5", entry("a"));
    const sent = writePack(await collectLibrary());
    emptyDatabases();
    expect(await bringBooks(sent, ignore)).toMatchObject({ brought: 0, behind: ["A"] });
  });
});

describe("a handover that breaks half way", () => {
  it("keeps the whole books of a pack that was cut short and names the others", async () => {
    const whole = pack([book("a", "alice"), book("b", "bobby"), book("c", "carol")]);
    const result = await bringBooks(whole.slice(0, whole.size - 7), ignore);
    expect(result).toMatchObject({ brought: 1, behind: ["B", "C"] });
    expect(await shelf()).toEqual(["a-epub-5"]);
    expect(await text("a")).toBe("alice");
    expect([...databases.get("pageturn-files")!.keys()]).toEqual(["a-epub-5"]);
  });

  it("goes on and names the books that did not fit, and a second try brings them", async () => {
    const sent = pack([book("a", "alice"), book("b", "bobby")]);
    during.fileWrite = () => void fullDatabases.add("pageturn-files");
    expect(await bringBooks(sent, ignore)).toMatchObject({ brought: 1, behind: ["B"] });
    expect(await shelf()).toEqual(["a-epub-5"]);
    during.fileWrite = ignore;
    fullDatabases.clear();
    expect(await bringBooks(sent, ignore)).toMatchObject({ brought: 2, behind: [] });
    expect(await text("b")).toBe("bobby");
  });

  it("leaves no file behind when the shelf entry does not fit", async () => {
    fullDatabases.add("pageturn-library");
    expect(await bringBooks(pack([book("a", "alice")]), ignore)).toMatchObject({ brought: 0, behind: ["A"] });
    expect([...databases.get("pageturn-files")!.keys()]).toEqual([]);
  });

  it("leaves out a book whose entry is broken and brings the rest", async () => {
    const broken = { entry: { id: "x" } as LibraryEntry, file: new Blob([]) };
    const result = await bringBooks(pack([broken, book("a", "alice")]), ignore);
    expect(result).toMatchObject({ brought: 1, behind: ["x"] });
    expect(await shelf()).toEqual(["a-epub-5"]);
  });

  it("refuses a file that is no pack or ends inside its list of books", async () => {
    await expect(readPack(new Blob(["PK..."]))).rejects.toThrow("Not a Pageturn book pack");
    await expect(readPack(pack([book("a", "alice")]).slice(0, 40))).rejects.toThrow("cut short");
    expect(await isPack(new Blob(["PAGETURN-BOOKS-1"]))).toBe(true);
    expect(await isPack(new Blob(["PAGETURN-BOOKS-2"]))).toBe(false);
  });
});

describe("bringing books to an app that is already used", () => {
  beforeEach(async () => {
    const here = entry("a", { openedAt: 50, location: { unit: 9, progress: 0 }, fraction: 0.6 });
    databases.get("pageturn-library")!.set("a-epub-5", here);
    databases.get("pageturn-files")!.set("a-epub-5", new Blob(["alice"]));
  });

  it("keeps the newer place and its own settings", async () => {
    const older = book("a", "alice", { openedAt: 20, location: { unit: 1, progress: 0 }, fraction: 0.1 });
    const result = await bringBooks(pack([older], { "pageturn-settings": "{}" }), ignore);
    expect(result).toEqual({ brought: 1, behind: [], settingsChanged: false });
    expect((await getEntry("a-epub-5"))?.location).toEqual({ unit: 9, progress: 0 });
    expect(settings.size).toBe(0);
  });

  it("keeps the text rules the app already changed", async () => {
    databases.get("pageturn-text-rules")!.set("r1", { id: "r1", name: "Mine" });
    const sent = writePack({ books: [], missing: [], settings: {}, ruleSets: [RULES] });
    await bringBooks(sent, ignore);
    expect(databases.get("pageturn-text-rules")!.get("r1")).toEqual({ id: "r1", name: "Mine" });
  });

  it("takes the place from the web app when that one is newer", async () => {
    const newer = book("a", "alice", { openedAt: 70, location: { unit: 12, progress: 0 }, fraction: 0.8 });
    await bringBooks(pack([newer]), ignore);
    expect((await getEntry("a-epub-5"))?.location).toEqual({ unit: 12, progress: 0 });
  });

  it("keeps the app's place when the web app only opened the book", async () => {
    await bringBooks(pack([book("a", "alice", { openedAt: 70 })]), ignore);
    expect(await getEntry("a-epub-5")).toMatchObject({ openedAt: 70, location: { unit: 9, progress: 0 } });
    const here = { location: { unit: 9, progress: 0 }, placedAt: 50, units: 12 };
    databases.get("pageturn-library")!.set("a-epub-5", entry("a", { openedAt: 70, ...here }));
    const old = { location: { unit: 1, progress: 0 }, placedAt: 5, units: 10 };
    await bringBooks(pack([book("a", "alice", { openedAt: 80, ...old })]), ignore);
    expect(await getEntry("a-epub-5")).toMatchObject({ units: 12 });
    expect(await getEntry("a-epub-5")).toMatchObject({ openedAt: 80, location: { unit: 9, progress: 0 } });
  });

  it("knows when the place was reached, not only when the book was opened", async () => {
    vi.spyOn(Date, "now").mockReturnValue(200);
    await saveBook(new Blob(["alice"]), "a", { title: "A", author: "", format: "epub" } as Book);
    const id = "a-5";
    await saveProgress(id, { unit: 2, progress: 0 }, 0.2);
    vi.spyOn(Date, "now").mockReturnValue(300);
    await saveBook(new Blob(["alice"]), "a", { title: "A", author: "", format: "epub" } as Book);
    await saveProgress(id, { unit: 2, progress: 0 }, 0.2, { unit: 2, progress: 0 }, undefined, false);
    expect(await getEntry(id)).toMatchObject({ openedAt: 300, placedAt: 200 });
    vi.restoreAllMocks();
  });

  it("knows a book the app saved under its earlier id", async () => {
    const file = new Blob(["vojna"]);
    const name = "Война и мир.epub";
    databases.get("pageturn-library")!.set("epub-5", { ...entry("w"), id: "epub-5", name });
    databases.get("pageturn-files")!.set("epub-5", file);
    const place = { location: { unit: 4, progress: 0 }, fraction: 0.5, units: 9, openedAt: 90 };
    const sent = { entry: { ...entry("w", place), id: "newer-id", name }, file };
    expect(await bringBooks(pack([sent]), ignore)).toMatchObject({ brought: 1, behind: [] });
    expect(await shelf()).toEqual(["a-epub-5", "epub-5"]);
    expect(await getEntry("epub-5")).toMatchObject({ id: "epub-5", location: { unit: 4 }, units: 9 });
  });

  it("saves a book new to the app under the id the app would give it", async () => {
    const sent = { entry: { ...entry("c"), id: "older-id" }, file: new Blob(["carol"]) };
    await bringBooks(pack([sent]), ignore);
    expect(await shelf()).toEqual(["a-epub-5", "c-epub-5"]);
  });

  it("never replaces another book of the same name and size", async () => {
    expect(await bringBooks(pack([book("a", "ALICE")]), ignore)).toMatchObject({ brought: 0, behind: ["A"] });
    expect(await text("a")).toBe("alice");
  });
});
