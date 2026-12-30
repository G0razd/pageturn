import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import { deleteBook, getEntry, listBooks, saveBook, saveProgress } from "../src/library/store.ts";
import type { SyncAnswer } from "../src/sync/account.ts";
import { SyncError, type SyncApi } from "../src/sync/api.ts";
import type { SyncedBook } from "../src/sync/book.ts";
import { syncClient, type SyncClient } from "../src/sync/client.ts";
import { databases, emptyDatabases } from "./memoryIdb.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);

const NOW = 1_800_000_000_000;
const KEY = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
const ALICE = "jfV37NRCq4cW74efu17N5MPtqMDgdvhquQZPVMQie1Q";
const FAR = { unit: 9, progress: 0.5, fraction: 0.8, units: 19, placedAt: NOW + 60_000 };

const page = { visibilityState: "visible" };
const onEntries = vi.fn();
const answer = (books: SyncedBook[] = []): SyncAnswer => ({ cursor: 1, now: Date.now(), books });

let api: { [Name in keyof SyncApi]: ReturnType<typeof vi.fn<SyncApi[Name]>> };
let client: SyncClient;

const sent = () => api.sync.mock.calls.map(([, , books]) => books);
const alice = (change: Partial<SyncedBook>): SyncedBook => ({
  mark: ALICE,
  title: "Alice",
  author: "",
  name: "alice.epub",
  format: "epub",
  size: 5,
  addedAt: NOW,
  openedAt: NOW,
  place: null,
  removedAt: null,
  ...change,
});

const addBook = (name: string, text = name) =>
  saveBook(new Blob([text]), name, { title: "Alice", author: "", format: "epub" } as Book);

async function signIn() {
  await client.sendCode("a@b.cz", "cs");
  await client.confirm("123456");
}

const onView = () => {
  const view = client.snapshot();
  if (view.stage !== "on") throw new Error(view.stage);
  return view;
};

beforeEach(() => {
  emptyDatabases();
  vi.useFakeTimers({ now: NOW });
  vi.stubGlobal("document", page);
  page.visibilityState = "visible";
  onEntries.mockClear();
  api = {
    requestCode: vi.fn(async () => ({ request: "r" })),
    confirmCode: vi.fn(async () => ({ token: "t", markKey: KEY, email: "a@b.cz" })),
    sync: vi.fn(async () => answer()),
    accountData: vi.fn(async () => ({})),
    deleteAccount: vi.fn(async () => ({})),
    signOut: vi.fn(async () => ({})),
  };
  client = syncClient(api, onEntries);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("sends nothing without an account", async () => {
  await addBook("alice.epub", "alice");
  await client.run();
  client.changed();
  expect(vi.getTimerCount()).toBe(0);
  await vi.advanceTimersByTimeAsync(60_000);
  await client.catchUp();
  expect(client.snapshot()).toEqual({ stage: "out", sentTo: null, ended: null });
  for (const call of Object.values(api)) expect(call).not.toHaveBeenCalled();
});

it("reads the clock of the server before it sends the first book", async () => {
  await addBook("alice.epub", "alice");
  api.sync.mockImplementation(async () => ({ cursor: 1, now: Date.now() + 600_000, books: [] }));
  await signIn();
  expect(sent()).toEqual([[], [alice({ addedAt: NOW + 600_000, openedAt: NOW + 600_000 })]]);
});

it("remembers the code request, but not longer than the code works", async () => {
  await client.sendCode("a@b.cz", "cs");
  const reopened = syncClient(api, onEntries);
  await reopened.run();
  expect(reopened.snapshot()).toEqual({ stage: "out", sentTo: "a@b.cz", ended: null });
  vi.setSystemTime(NOW + 600_000);
  await expect(reopened.confirm("123456")).rejects.toThrow("code-expired");
  expect(api.confirmCode).not.toHaveBeenCalled();
});

describe("with an account", () => {
  beforeEach(async () => {
    await addBook("alice.epub", "alice");
    await saveProgress("alice-epub-5", { unit: 2, progress: 0 }, 0.1, undefined, 19);
    await signIn();
    api.sync.mockClear();
    onEntries.mockClear();
  });

  it("takes the newer place of another device and tells the shelf", async () => {
    api.sync.mockResolvedValue(answer([alice({ place: FAR })]));
    await client.run();
    expect(await getEntry("alice-epub-5")).toMatchObject({
      location: { unit: 9, progress: 0.5 },
      fraction: 0.8,
      placedAt: NOW + 60_000,
    });
    expect(onEntries).toHaveBeenCalledTimes(1);
  });

  it("gives a newly opened file its place even without a connection", async () => {
    await deleteBook("alice-epub-5");
    api.sync.mockResolvedValue(answer([alice({ place: FAR })]));
    await client.run();
    api.sync.mockRejectedValue(new SyncError("offline"));
    vi.setSystemTime(NOW + 1000);
    await addBook("alice.epub", "alice");
    await client.run();
    expect((await getEntry("alice-epub-5"))?.location).toEqual({ unit: 9, progress: 0.5 });
    expect(onView().problem).toBe("offline");
  });

  it("reports a removal with the time the book was last seen, not the time of the connection", async () => {
    api.sync.mockResolvedValue(answer([alice({})]));
    await client.run();
    await deleteBook("alice-epub-5");
    api.sync.mockRejectedValueOnce(new SyncError("offline"));
    vi.setSystemTime(NOW + 1000);
    await client.run();
    vi.setSystemTime(NOW + 90_000);
    api.sync.mockClear();
    await client.run();
    expect(sent()).toEqual([[alice({ title: "", name: "", removedAt: NOW })]]);
  });

  it("lists a book of another device and forgets it on request", async () => {
    api.sync.mockResolvedValue(answer([alice({ mark: "other", title: "R.U.R." })]));
    await client.run();
    expect(onView().elsewhere.map(({ title }) => title)).toEqual(["R.U.R."]);
    api.sync.mockClear();
    api.sync.mockImplementation(async (_token, _since, books) => answer(books));
    await client.forget("other");
    expect(onView().elsewhere).toEqual([]);
    expect(sent().flat()).toContainEqual(alice({ mark: "other", title: "", name: "", removedAt: NOW }));
    api.sync.mockResolvedValue(answer([alice({ mark: "other", title: "R.U.R.", openedAt: NOW + 1000 })]));
    await client.run();
    expect(onView().elsewhere.map(({ title }) => title)).toEqual(["R.U.R."]);
  });

  it("sends at most 200 books at once", async () => {
    for (let index = 0; index < 201; index++) await addBook(`book-${index}.epub`);
    await client.run();
    expect(sent().map((books) => books.length)).toEqual([200, 2]);
  });

  it("ends when the server no longer knows the device, and keeps the books", async () => {
    api.sync.mockRejectedValue(new SyncError("signed-out"));
    await client.run();
    expect(client.snapshot()).toEqual({ stage: "out", sentTo: null, ended: "a@b.cz" });
    expect(databases.get("pageturn-sync")!.has("account")).toBe(false);
    expect((await listBooks()).map(({ id }) => id)).toEqual(["alice-epub-5"]);
  });

  it("keeps a new account when the answer refuses the old one", async () => {
    let refuse = (_: SyncError) => {};
    api.sync.mockReturnValueOnce(new Promise((_, reject) => (refuse = reject)));
    const running = client.run();
    await vi.advanceTimersByTimeAsync(50);
    await client.signOut();
    api.confirmCode.mockResolvedValue({ token: "t2", markKey: KEY, email: "a@b.cz" });
    await syncClient(api, onEntries).sendCode("a@b.cz", "cs");
    const confirmed = syncClient(api, onEntries).confirm("123456");
    await vi.advanceTimersByTimeAsync(50);
    refuse(new SyncError("signed-out"));
    await Promise.all([running, confirmed]);
    expect(databases.get("pageturn-sync")!.get("account")).toMatchObject({ token: "t2" });
    expect(databases.get("pageturn-sync")!.has("ended")).toBe(false);
    expect(onView().email).toBe("a@b.cz");
  });

  it("does not say sync has stopped when the reader deleted the account during a run", async () => {
    let refuse = (_: SyncError) => {};
    api.sync.mockReturnValueOnce(new Promise((_, reject) => (refuse = reject)));
    const running = client.run();
    await vi.advanceTimersByTimeAsync(50);
    await client.deleteAccount();
    refuse(new SyncError("signed-out"));
    await running;
    expect(client.snapshot()).toEqual({ stage: "out", sentTo: null, ended: null });
  });

  it("does not report a book as removed when the same file came back under another name", async () => {
    api.sync.mockResolvedValue(answer([alice({})]));
    await client.run();
    await deleteBook("alice-epub-5");
    await addBook("alice (1).epub", "alice");
    api.sync.mockClear();
    vi.setSystemTime(NOW + 1000);
    await client.run();
    expect(
      sent()
        .flat()
        .filter(({ removedAt }) => removedAt !== null),
    ).toEqual([]);
  });

  it("goes on with the other books when one file cannot be read", async () => {
    const broken = new Blob(["broken"]);
    broken.slice = () => {
      throw new DOMException("gone", "NotReadableError");
    };
    await saveBook(broken, "broken.epub", { title: "Broken", author: "", format: "epub" } as Book);
    await addBook("whole.epub");
    await client.run();
    expect(onView().problem).toBeNull();
    expect(
      sent()
        .flat()
        .map(({ name }) => name),
    ).toEqual(["alice.epub", "whole.epub"]);
  });

  it("finds an account that another tab signed in to", async () => {
    const other = syncClient(api, onEntries);
    await client.signOut();
    await other.run();
    expect(other.snapshot().stage).toBe("out");
    await signIn();
    await other.catchUp();
    expect(other.snapshot().stage).toBe("on");
  });

  it("measures the clock again after each start of the app", async () => {
    api.sync.mockResolvedValueOnce({ cursor: 1, now: NOW + 600_000, books: [] });
    await syncClient(api, onEntries).run();
    expect(sent()[0]).toEqual([]);
    expect(sent()[1]?.[0]).toMatchObject({ openedAt: NOW + 600_000 });
  });

  it("keeps the removal of a book it did not know yet for the next run", async () => {
    await addBook("bob.epub", "bob");
    api.sync.mockRejectedValueOnce(new SyncError("offline"));
    await client.run();
    const bob = sent()[0]!.find(({ name }) => name === "bob.epub")!;
    await deleteBook("bob-epub-3");
    api.sync.mockResolvedValue(answer([bob]));
    await client.run();
    api.sync.mockClear();
    await client.run();
    expect(sent().flat()).toContainEqual({ ...bob, title: "", name: "", removedAt: NOW });
  });

  it("measures the clock for an account that another tab signed in to", async () => {
    const other = syncClient(api, onEntries);
    await client.signOut();
    await other.sendCode("a@b.cz", "cs");
    api.confirmCode.mockResolvedValue({ token: "t2", markKey: KEY, email: "a@b.cz" });
    api.sync.mockRejectedValueOnce(new SyncError("offline"));
    await other.confirm("123456");
    api.sync.mockClear();
    await client.run();
    expect(sent()[0]).toEqual([]);
  });

  it("stays signed out when an answer comes after signing out", async () => {
    let finish = (_: SyncAnswer) => {};
    api.sync.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const running = client.run();
    await vi.advanceTimersByTimeAsync(50);
    await client.signOut();
    finish(answer());
    await running;
    expect(client.snapshot()).toEqual({ stage: "out", sentTo: null, ended: null });
    expect(databases.get("pageturn-sync")!.has("account")).toBe(false);
  });

  it("keeps the account when deleting it fails", async () => {
    api.deleteAccount.mockRejectedValue(new SyncError("offline"));
    await expect(client.deleteAccount()).rejects.toThrow("offline");
    expect(databases.get("pageturn-sync")!.has("account")).toBe(true);
  });

  it("syncs at most every 20 seconds while reading, and at once when the app is hidden", async () => {
    client.changed();
    client.changed();
    await vi.advanceTimersByTimeAsync(19_000);
    expect(api.sync).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(api.sync).toHaveBeenCalledTimes(1);
    page.visibilityState = "hidden";
    client.changed();
    await vi.advanceTimersByTimeAsync(10);
    expect(api.sync).toHaveBeenCalledTimes(2);
  });

  it("does not ask again within five seconds of an answer", async () => {
    await client.catchUp();
    expect(api.sync).not.toHaveBeenCalled();
    vi.setSystemTime(NOW + 5_000);
    await client.catchUp();
    expect(api.sync).toHaveBeenCalledTimes(1);
  });
});
