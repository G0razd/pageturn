// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import type { PrintSetup } from "../src/export/printOptions.ts";
import { parseSendRoute, sendAddress } from "../src/handover/route.ts";
import type { Incoming } from "../src/native/bridge.ts";

const SETUP: PrintSetup = {
  options: { paper: "a4", margins: "normal", header: false, footer: false, toc: false },
  typography: { font: "serif", lineHeight: 1.4, paragraphSpacing: 0, justify: false, hyphenate: false },
};

const BOOK: Book = {
  kind: "reflow",
  format: "txt",
  title: "Alice",
  author: "",
  css: "",
  chapters: [{ title: "One", html: "<p>Down the hole</p>", text: "Down the hole" }],
  toc: [],
  destroy: () => undefined,
};

const waiting: { incoming: Incoming; file: File | null }[] = [];
const listeners = new Map<string, () => void>();

vi.mock("../src/native/bridge.ts", () => ({
  onNative: (event: string, handler: () => void) => {
    listeners.set(event, handler);
    return () => listeners.delete(event);
  },
  takeIncoming: async () => waiting.map(({ incoming }) => incoming),
  readIncoming: async ({ id }: Incoming) => {
    const [taken] = waiting.splice(
      waiting.findIndex(({ incoming }) => incoming.id === id),
      1,
    );
    const file = taken?.file;
    if (!file) throw new Error("gone");
    return file;
  },
}));

Blob.prototype.text ??= function (this: Blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(this);
  });
};

const arrive = (name: string, content: string | null) =>
  waiting.push({
    incoming: { id: waiting.length + 1, name, size: 1 },
    file: content === null ? null : new File([content], name),
  });

const names = (calls: unknown[][]) => calls.map(([file]) => (file as File | null)?.name ?? null);

beforeEach(() => {
  vi.resetModules();
  waiting.length = 0;
  listeners.clear();
  window.location.hash = "#/library";
});

afterEach(async () => (await import("../src/shell.ts")).configureShell(null));

it("opens a file the app was started with, even when it arrives before the page listens", async () => {
  const { onBook, watchIncoming } = await import("../src/native/incoming.ts");
  arrive("alice.epub", "PK");
  watchIncoming();
  await vi.waitFor(() => expect(waiting).toHaveLength(0));
  const open = vi.fn();
  await new Promise((resolve) => setTimeout(resolve, 20));
  onBook(open);
  expect(names(open.mock.calls)).toEqual(["alice.epub"]);
  expect(window.location.hash).toBe("#/library");
});

it("takes a saved library to the bringing screen, whatever the file is called", async () => {
  const { onBook, onPack, isPackWaiting, watchIncoming } = await import("../src/native/incoming.ts");
  const open = vi.fn();
  onBook(open);
  arrive("download.bin", "PAGETURN-BOOKS-1");
  watchIncoming();
  await vi.waitFor(() => expect(window.location.hash).toBe("#/bring"));
  expect(isPackWaiting()).toBe(true);
  const add = vi.fn();
  onPack(add);
  expect(names(add.mock.calls)).toEqual(["download.bin"]);
  expect(isPackWaiting()).toBe(false);
  expect(open).not.toHaveBeenCalled();
});

it("says so when a shared file cannot be read", async () => {
  const { onBook, watchIncoming } = await import("../src/native/incoming.ts");
  const open = vi.fn();
  onBook(open);
  arrive("gone.pdf", null);
  watchIncoming();
  await vi.waitFor(() => expect(names(open.mock.calls)).toEqual([null]));
});

it("opens the other files when one of them cannot be read", async () => {
  const { onBook, watchIncoming } = await import("../src/native/incoming.ts");
  arrive("gone.pdf", null);
  arrive("alice.epub", "PK");
  arrive("rur.mobi", "PK");
  watchIncoming();
  await vi.waitFor(() => expect(waiting).toHaveLength(0));
  await new Promise((resolve) => setTimeout(resolve, 20));
  const open = vi.fn();
  onBook(open);
  expect(names(open.mock.calls)).toEqual([null, "alice.epub", "rur.mobi"]);
});

it("prints the pictures of the page and leaves one it cannot read", async () => {
  const { inlineBlobs } = await import("../src/native/inlineBlobs.ts");
  const html = '<img src="blob:https://app.test/1-a"><img src="blob:https://app.test/2-b"><p>blob</p>';
  const read = async (address: string) => {
    if (address.endsWith("2-b")) throw new Error("gone");
    return "data:image/png;base64,AA==";
  };
  expect(await inlineBlobs(html, read)).toBe(
    '<img src="data:image/png;base64,AA=="><img src="blob:https://app.test/2-b"><p>blob</p>',
  );
});

it("lets the app save and print by its own means", async () => {
  const { configureShell } = await import("../src/shell.ts");
  const { downloadBlob } = await import("../src/export/download.ts");
  const { runExport } = await import("../src/export/runExport.ts");
  const { printBook } = await import("../src/export/print.ts");
  const saveFile = vi.fn(async () => true);
  const printHtml = vi.fn(async () => undefined);
  configureShell({
    webApp: "",
    privacyPage: "",
    Bring: () => null,
    bookFiles: [],
    openPicked: () => undefined,
    onBook: () => () => undefined,
    download: (url) => url,
    saveFile,
    printHtml,
  });
  const blob = new Blob(["a"]);
  expect(await downloadBlob(blob, "a.txt")).toBe(true);
  saveFile.mockResolvedValueOnce(false);
  expect(await runExport(BOOK, "txt")).toEqual({ kind: "unsaved" });
  saveFile.mockRejectedValueOnce(new Error("no room"));
  await expect(runExport(BOOK, "txt")).rejects.toThrow("no room");
  expect(saveFile).toHaveBeenCalledWith(blob, "a.txt");
  await printBook({ title: "Alice", author: "", css: "", chapters: [], toc: [] }, SETUP);
  expect(printHtml).toHaveBeenCalledWith(expect.stringContaining("<title>Alice</title>"), "Alice");
  expect(document.querySelector("iframe")).toBeNull();
});

it("sends books only to an open port of this device, with the key the app made", () => {
  const key = "0123456789abcdef0123456789abcdef";
  expect(sendAddress("https://books.example", { port: 50123, key })).toBe(
    `https://books.example/#/send?port=50123&key=${key}`,
  );
  expect(parseSendRoute(`#/send?port=50123&key=${key}`)).toEqual({ target: { port: 50123, key } });
  expect(parseSendRoute("#/send")).toEqual({ target: null });
  expect(parseSendRoute(`#/send?port=80&key=${key}`)).toEqual({ target: null });
  expect(parseSendRoute("#/send?port=50123&key=../../x")).toEqual({ target: null });
  expect(parseSendRoute("#/library")).toBeNull();
});
