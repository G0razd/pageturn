import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import { markRemoved, saveBook } from "../src/library/store.ts";
import { storedCopy } from "../src/library/storedCopy.ts";
import { isSameAddress } from "../src/remote/allowedUrl.ts";
import { freshOrStored } from "../src/remote/freshOrStored.ts";
import { databases, emptyDatabases } from "./memoryIdb.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);

const BOOK = { title: "Alice", author: "Carroll", format: "epub" } as Book;
const save = (text: string, name: string, sourceUrl?: string) =>
  saveBook(new Blob([text]), name, BOOK, undefined, sourceUrl);

describe("isSameAddress", () => {
  it("compares addresses as the browser reads them", () => {
    expect(isSameAddress(" HTTPS://Example.com:443/a b.epub", "https://example.com/a%20b.epub")).toBe(true);
    expect(isSameAddress("https://example.com/a.epub?v=1", "https://example.com/a.epub?v=2")).toBe(false);
    expect(isSameAddress("http://example.com/a.epub", "https://example.com/a.epub")).toBe(false);
  });

  it("never matches two addresses that cannot be used", () => {
    expect(isSameAddress("example.com/a.epub", "example.com/a.epub")).toBe(false);
  });
});

describe("storedCopy", () => {
  beforeEach(emptyDatabases);

  it("finds the file saved from the same address, also when it was typed differently", async () => {
    await save("local", "local.epub");
    await save("other", "other.epub", "https://example.com/other.epub");
    await save("alice", "alice.epub", "https://Example.com/my alice.epub");
    const copy = await storedCopy("https://example.com/my%20alice.epub");
    expect(copy?.name).toBe("alice.epub");
    expect(await copy?.blob.text()).toBe("alice");
  });

  it("finds nothing for another address or a removed book", async () => {
    await save("alice", "alice.epub", "https://example.com/alice.epub");
    expect(await storedCopy("https://example.com/other.epub")).toBeUndefined();
    await markRemoved("alice-epub-5", 1);
    expect(await storedCopy("https://example.com/alice.epub")).toBeUndefined();
  });

  it("passes over an entry whose file is gone", async () => {
    await save("alice", "alice.epub", "https://example.com/alice.epub");
    await save("newer alice", "alice.epub", "https://example.com/alice.epub");
    databases.get("pageturn-files")!.delete("alice-epub-5");
    expect(await (await storedCopy("https://example.com/alice.epub"))?.blob.text()).toBe("newer alice");
    databases.get("pageturn-files")!.clear();
    expect(await storedCopy("https://example.com/alice.epub")).toBeUndefined();
  });
});

describe("freshOrStored", () => {
  const fresh = { blob: new Blob(["fresh"]), name: "fresh.epub" };
  const old = { blob: new Blob(["old"]), name: "old.epub" };
  const offline = async () => Promise.reject(new Error("offline"));
  const { signal } = new AbortController();

  it("takes the download whenever it works", async () => {
    const stored = vi.fn(async () => old);
    expect(await freshOrStored(async () => fresh, stored, signal)).toBe(fresh);
    expect(stored).not.toHaveBeenCalled();
  });

  it("takes the stored copy when the download fails", async () => {
    expect(await freshOrStored(offline, async () => old, signal)).toBe(old);
  });

  it("gives the reason of the failed download when there is no copy to read", async () => {
    await expect(freshOrStored(offline, async () => undefined, signal)).rejects.toThrow("offline");
    const unreadable = async () => Promise.reject(new Error("no storage"));
    await expect(freshOrStored(offline, unreadable, signal)).rejects.toThrow("offline");
  });

  it("opens nothing after the reader cancelled", async () => {
    await expect(freshOrStored(offline, async () => old, AbortSignal.abort())).rejects.toThrow("offline");
  });
});
