// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import type { Reader } from "../src/reader/Reader.tsx";
import type { FetchedBook } from "../src/remote/fetchBook.ts";
import { flushEvents, until } from "./until.ts";

interface Launch {
  files?: { getFile(): Promise<File> }[];
  targetURL?: string;
}

const downloads = vi.hoisted(
  () => [] as { url: string; finish(name: string): void; fail(error: Error): void }[],
);

const stored = vi.hoisted(
  () =>
    [] as { id: string; name: string; title: string; author: string; format: string; sourceUrl: string }[],
);

vi.mock("../src/book/open.ts", async (original) => ({
  ...(await original<typeof import("../src/book/open.ts")>()),
  openBook: async () => ({ kind: "paged", title: "", destroy: () => undefined }) as unknown as Book,
}));
vi.mock("../src/remote/fetchBook.ts", () => ({
  fetchBook: (url: string) =>
    new Promise<FetchedBook>((resolve, reject) =>
      downloads.push({ url, finish: (name) => resolve({ blob: new Blob(["x"]), name }), fail: reject }),
    ),
}));
vi.mock("../src/library/HeroBook.tsx", () => ({ HeroBook: () => null }));
vi.mock("../src/library/thumbnail.ts", () => ({ thumbnail: async () => undefined }));
vi.mock("../src/library/store.ts", async (original) => ({
  ...(await original<typeof import("../src/library/store.ts")>()),
  listBooks: async () => [...stored],
  purgeExpired: async () => undefined,
  markRemoved: async () => undefined,
  restoreBook: async () => undefined,
  getEntry: async () => undefined,
  loadFile: async (id: string) => (id === "own" || id === "kept" ? new Blob(["x"]) : undefined),
  saveBook: async (_file: Blob, name: string) => ({ entry: { id: name }, kept: true }),
}));
vi.mock("../src/reader/Reader.tsx", () => ({
  Reader: ({ bookId, initial }: ComponentProps<typeof Reader>) => (
    <div id="reader">{`${bookId} ${initial.unit}/${initial.progress}`}</div>
  ),
}));

const LINK = "https://example.com/shared.epub";
const SHARED = `/?url=${encodeURIComponent(LINK)}`;
const TARGET = `http://localhost:3000${SHARED}`;

vi.setConfig({ testTimeout: 20_000 });

let root: Root | null = null;
let deliver: (launch: Launch) => void;

const shown = () => document.querySelector("#reader")?.textContent ?? null;
const address = () => `${window.location.pathname}${window.location.search}${window.location.hash}`;
const urls = () => downloads.map(({ url }) => url);

async function load(path: string, { reload = false, launch }: { reload?: boolean; launch?: Launch } = {}) {
  if (root) act(() => root!.unmount());
  window.history.replaceState(null, "", path);
  downloads.length = 0;
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([
    { type: reload ? "reload" : "navigate" } as unknown as PerformanceEntry,
  ]);
  vi.stubGlobal("launchQueue", {
    setConsumer(consumer: typeof deliver) {
      deliver = consumer;
      if (launch) consumer(launch);
      launch = undefined;
    },
  });
  document.body.innerHTML = '<div id="ui"></div>';
  vi.resetModules();
  const { App } = await import("../src/App.tsx");
  const { createElement } = await import("react");
  root = createRoot(document.querySelector("#ui")!);
  await act(async () => root!.render(createElement(App)));
  await flushEvents();
}

const send = async (launch: Launch) => {
  await act(async () => deliver(launch));
  await flushEvents();
};

const finish = async (index: number, name: string) => {
  await act(async () => downloads[index]!.finish(name));
  await flushEvents();
};

const fail = async (index: number) => {
  await act(async () => downloads[index]!.fail(new Error("The link is dead.")));
  await flushEvents();
};

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  stored.length = 0;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("opens a link handed to the running app at its place", async () => {
  await load("/#/library", { launch: { files: [], targetURL: "http://localhost:3000/" } });
  await send({ files: [], targetURL: `${TARGET}&at=3.500` });
  await until(() => expect(urls()).toEqual([LINK]));
  await finish(0, "shared");
  await until(() => expect(shown()).toBe("shared 3/0.5"));
  await until(() => expect(address()).toBe("/#/read/shared"));
});

it("opens an embed link as a normal book in the running app", async () => {
  await load("/#/library");
  await send({ targetURL: `${TARGET}&embed=1` });
  await finish(0, "shared");
  await until(() => expect(address()).toBe("/#/read/shared"));
});

it("downloads the link the app was started with once", async () => {
  await load(SHARED, { launch: { files: [], targetURL: TARGET } });
  await until(() => expect(urls()).toEqual([LINK]));
  await finish(0, "shared");
  await send({ targetURL: TARGET });
  await until(() => expect(urls()).toEqual([LINK, LINK]));
});

it("opens a file handed to the app and not its address", async () => {
  await load("/#/library");
  await send({ files: [{ getFile: async () => new File(["x"], "local") }], targetURL: TARGET });
  await until(() => expect(shown()).toBe("local 0/0"));
  expect(urls()).toEqual([]);
});

it("ignores an address on another site or without a book link", async () => {
  await load("/#/library");
  await send({ targetURL: `https://evil.example${SHARED}` });
  await send({ targetURL: "http://localhost:3000/#/home" });
  await send({});
  expect(urls()).toEqual([]);
  expect(address()).toBe("/#/library");
});

it("opens the reader's own book after a reload, not the link before it", async () => {
  await load(`${SHARED}#/read/own`, { reload: true });
  expect(urls()).toEqual([]);
  await until(() => expect(shown()).toBe("own 0/0"));
});

it.each([SHARED, `/#/open?url=${encodeURIComponent(LINK)}`])(
  "leaves no link behind the opened book in %s",
  async (path) => {
    await load(path);
    await finish(0, "shared");
    await until(() => expect(address()).toBe("/#/read/shared"));
    await act(async () => window.history.back());
    await until(() => expect(address()).toBe("/"));
  },
);

it("keeps the link while it downloads and drops it soon after the download failed", async () => {
  await load(SHARED);
  expect(address()).toBe("/?url=https%3A%2F%2Fexample.com%2Fshared.epub");
  await load(address(), { reload: true });
  await until(() => expect(urls()).toEqual([LINK]));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await fail(0);
  await until(() => expect(alert()).toContain("The link is dead."));
  expect(address()).toBe("/?url=https%3A%2F%2Fexample.com%2Fshared.epub");
  vi.advanceTimersByTime(3000);
  await until(() => expect(address()).toBe("/"));
});

it("keeps the address of an embedded book, also when it failed", async () => {
  await load(`${SHARED}&embed=1`);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await fail(0);
  await until(() => expect(alert()).toBe("The link is dead."));
  vi.advanceTimersByTime(3000);
  expect(address()).toBe("/?url=https%3A%2F%2Fexample.com%2Fshared.epub&embed=1");
});

const INVALID = "Enter a link that starts with http:// or https://.";
const keep = (sourceUrl: string) =>
  stored.push({ id: "kept", name: "kept", title: "Kept", author: "", format: "epub", sourceUrl });
const alert = () => document.querySelector('[role="alert"]')?.textContent?.trim() ?? null;

it.each(["www.example.com/book.epub", "javascript%3Aalert(1)"])(
  "says on the start page that the link to %s is wrong and then drops it",
  async (wrong) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await load(`/?url=${wrong}`);
    await until(() => expect(alert()).toBe(INVALID));
    expect(document.querySelector(".pt-library")).not.toBeNull();
    expect(urls()).toEqual([]);
    vi.advanceTimersByTime(3000);
    await until(() => expect(address()).toBe("/"));
  },
);

it("scrolls to the message, which a phone shows below the fold", async () => {
  const scrolled: unknown[] = [];
  Element.prototype.scrollIntoView = function (options) {
    scrolled.push([this.textContent, options]);
  };
  await load("/?url=www.example.com/book.epub#/home");
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  expect(scrolled).toEqual([[INVALID, { block: "nearest" }]]);
});

it("keeps an embedded frame with a wrong link a small frame that says so", async () => {
  await load("/?url=www.example.com/book.epub&embed=1");
  expect(document.querySelector("#ui")?.textContent?.trim()).toBe(INVALID);
  expect(document.querySelector(".pt-embed-status")).not.toBeNull();
  expect(document.querySelector(".pt-library")).toBeNull();
  expect(urls()).toEqual([]);
});

it("says that a wrong link handed to the running app is wrong", async () => {
  await load("/#/library");
  await send({ targetURL: "http://localhost:3000/?url=www.example.com/book.epub" });
  await until(() => expect(alert()).toBe(INVALID));
});

it("starts without a message when the address holds no link", async () => {
  await load("/");
  expect(alert()).toBeNull();
  expect(document.querySelector(".pt-library")).not.toBeNull();
});

it("opens the stored book at the shared place when the download fails", async () => {
  keep("https://EXAMPLE.com/shared.epub");
  await load(`${SHARED}&at=3.500`);
  await until(() => expect(urls()).toEqual([LINK]));
  expect(shown()).toBeNull();
  await fail(0);
  await until(() => expect(shown()).toBe("kept 3/0.5"));
  await until(() => expect(address()).toBe("/#/read/kept"));
  expect(alert()).toBeNull();
});

it("takes back the removal of a book whose link is opened again, also when it was typed differently", async () => {
  keep("https://EXAMPLE.com/shared.epub");
  await load("/#/library");
  const undo = () => document.querySelector(".pt-undo-item") !== null;
  await act(async () => document.querySelector<HTMLButtonElement>(".pt-book-remove")!.click());
  expect(undo()).toBe(true);
  await send({ targetURL: TARGET });
  await act(async () =>
    [...document.querySelectorAll("button")].find(({ textContent }) => textContent === "Cancel")!.click(),
  );
  await until(() => expect(document.querySelector(".pt-library")).not.toBeNull());
  expect(undo()).toBe(false);
});

it("opens the downloaded book although an older one is stored", async () => {
  keep(LINK);
  await load(SHARED);
  await finish(0, "newer");
  await until(() => expect(shown()).toBe("newer 0/0"));
});

it("keeps the library out of an embedded frame whose download fails", async () => {
  keep(LINK);
  await load(`${SHARED}&embed=1`);
  await fail(0);
  await until(() => expect(alert()).toBe("The link is dead."));
  expect(shown()).toBeNull();
});

it("opens a link clicked again after a reload, which hands over nothing", async () => {
  await load(SHARED, { reload: true });
  await finish(0, "shared");
  await send({ targetURL: TARGET });
  await until(() => expect(urls()).toEqual([LINK, LINK]));
});

it("opens another link handed over first than the one in the address", async () => {
  await load(SHARED);
  await send({ targetURL: `${TARGET}&at=3.500` });
  await finish(1, "shared");
  await until(() => expect(shown()).toBe("shared 3/0.5"));
});

it("lets a clicked link win over a book of the shelf that still opens", async () => {
  await load("/#/read/own", { launch: { targetURL: TARGET } });
  await finish(0, "shared");
  await until(() => expect(shown()).toBe("shared 0/0"));
});
