// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { packageRoot } from "../scripts/third-party-notices.mjs";
import { openDjvu } from "../src/book/djvu.ts";
import type { Book } from "../src/book/types.ts";
import { I18nProvider, useDocumentLocale, useLocale, useT } from "../src/i18n/I18nProvider.tsx";
import { setActiveLocale } from "../src/i18n/translate.ts";
import { PageturnReader } from "../src/package/PageturnReader.tsx";
import { useOpenBook, type BookSource } from "../src/package/useOpenBook.ts";
import { relativeTo } from "../src/plugins/selection.ts";
import { hearsKey } from "../src/reader/keyScope.ts";
import { useSettings, type SavedSettings } from "../src/reader/settings.ts";
import { SettingsProvider } from "../src/reader/SettingsProvider.tsx";
import { fetchBook } from "../src/remote/fetchBook.ts";
import { until } from "./until.ts";

const SETTINGS_KEY = "pageturn-settings";

let root: Root;
let stored: Map<string, string>;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  stored = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  });
  setActiveLocale("en");
  Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(this);
    });
  };
  document.documentElement.lang = "xx";
  document.body.innerHTML = '<input id="field"><div id="ui"></div>';
  root = createRoot(document.querySelector("#ui")!);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

const render = (node: ReactNode) => act(async () => root.render(node));
const ui = () => document.querySelector("#ui")!;

function Theme() {
  const [settings, update] = useSettings();
  return <button onClick={() => update({ theme: "black" })}>{`${settings.theme} ${settings.scale}`}</button>;
}

it("takes settings from the host, reports changes and leaves the browser's own store alone", async () => {
  stored.set(SETTINGS_KEY, JSON.stringify({ layout: "custom", theme: "contrast", scale: 2 }));
  const changes: SavedSettings[] = [];
  const show = (settings: Partial<SavedSettings>) =>
    render(
      <SettingsProvider settings={settings} onChange={(next) => changes.push(next)}>
        <Theme />
      </SettingsProvider>,
    );
  await show({ theme: "sepia" });
  expect(ui().textContent).toBe("sepia auto");
  act(() => ui().querySelector("button")!.click());
  expect(ui().textContent).toBe("black auto");
  expect(changes.map(({ theme }) => theme)).toEqual(["black"]);
  expect(JSON.parse(stored.get(SETTINGS_KEY)!)).toMatchObject({ theme: "contrast" });
  await show({ theme: "sepia" });
  expect(ui().textContent).toBe("black auto");
  await show({ scale: 1.3 });
  expect(ui().textContent).toBe("black 1.3");
});

it("keeps the sizes a host asks for and changes them from the host's own settings", async () => {
  stored.set(SETTINGS_KEY, JSON.stringify({ version: 2, layout: "custom", marginX: 90 }));
  function Margins() {
    const [settings, update] = useSettings();
    const widen = () => update(({ marginX }) => ({ marginX: Number(marginX) + 2 }));
    return <button onClick={widen}>{`${settings.marginX} ${settings.marginY}`}</button>;
  }
  await render(
    <SettingsProvider settings={{ layout: "custom", marginX: 28 }}>
      <Margins />
    </SettingsProvider>,
  );
  expect(ui().textContent).toBe("28 auto");
  act(() => ui().querySelector("button")!.click());
  expect(ui().textContent).toBe("30 auto");
});

it("remembers settings in the browser when the host gives none", async () => {
  await render(
    <SettingsProvider>
      <Theme />
    </SettingsProvider>,
  );
  act(() => ui().querySelector("button")!.click());
  expect(JSON.parse(stored.get(SETTINGS_KEY)!)).toMatchObject({ theme: "black" });
});

it("uses the host's language without touching the page, and only the app sets the page's language", async () => {
  function Label() {
    const { fixed } = useLocale();
    return `${useT()("reader.contents")} ${fixed}`;
  }
  function AppLabel() {
    useDocumentLocale();
    return null;
  }
  await render(
    <I18nProvider locale="de">
      <Label />
    </I18nProvider>,
  );
  expect(ui().textContent).toBe("Inhalt true");
  expect(document.documentElement.lang).toBe("xx");
  await render(
    <I18nProvider locale="ar">
      <AppLabel />
    </I18nProvider>,
  );
  expect(document.documentElement.lang).toBe("ar");
  expect(document.documentElement.dir).toBe("rtl");
  document.documentElement.dir = "";
});

it("hears keys only while the reader is in use", () => {
  const scope = document.createElement("div");
  const inside = scope.appendChild(document.createElement("button"));
  const field = document.querySelector("#field");
  expect(hearsKey(scope, true, inside)).toBe(true);
  expect(hearsKey(scope, true, document.body)).toBe(true);
  expect(hearsKey(scope, false, document.body)).toBe(false);
  expect(hearsKey(scope, true, field)).toBe(false);
});

it("places a selection inside a reader that does not start at the page's corner", () => {
  expect(relativeTo({ top: 150, bottom: 170, left: 300, right: 340 }, { top: 100, left: 250 })).toEqual({
    top: 50,
    bottom: 70,
    left: 50,
    right: 90,
  });
});

it("goes through a proxy only when the host has one", async () => {
  const requested: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    requested.push(url);
    if (!url.startsWith("/proxy")) throw new TypeError("Failed to fetch");
    return new Response("book");
  });
  const url = "https://books.test/alice.txt";
  await expect(fetchBook(url, () => undefined)).rejects.toThrow("The link could not be reached");
  expect(requested).toEqual(["https://books.test/alice.txt"]);
  const { name } = await fetchBook(
    url,
    () => undefined,
    (target) => `/proxy?${target}`,
  );
  expect(name).toBe("alice.txt");
  expect(requested[2]).toBe("/proxy?https://books.test/alice.txt");
});

it("says what is missing when a DjVu book opens without the decoder's address", async () => {
  const failure = await openDjvu(new Blob(["x"]), "a.djvu").catch((error: Error) => error);
  expect((failure as Error).message).toBe("The DjVu decoder could not be loaded.");
  expect(((failure as Error).cause as Error).message).toContain("djvuScript");
});

it("tells the host and the reader when a file cannot be opened", async () => {
  const onError = vi.fn<(error: Error) => void>();
  await render(<PageturnReader file={new File(["?"], "notes.xyz")} locale="en" onError={onError} />);
  await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
  expect(ui().querySelector('[role="alert"]')!.textContent).toContain("notes.xyz");
  expect(ui().querySelector(".pageturn")!.getAttribute("lang")).toBe("en");
});

it("asks for the password of a protected PDF without taking the host page's focus", async () => {
  vi.doMock("../src/book/pdf.ts", () => ({
    openPdf: async (_file: Blob, _name: string, ask: (wrong: boolean) => Promise<string>) => ask(false),
  }));
  document.querySelector<HTMLElement>("#field")!.focus();
  await render(<PageturnReader file={new File(["%PDF-1.4"], "tales.pdf")} locale="de" />);
  await vi.waitFor(() => expect(ui().textContent).toContain("Dieses PDF braucht ein Passwort"));
  expect(document.activeElement!.id).toBe("field");
  await render(<PageturnReader file={new File(["?"], "notes.xyz")} locale="de" />);
  await vi.waitFor(() => expect(ui().querySelector('[role="alert"]')!.textContent).toContain("notes.xyz"));
  expect(ui().querySelector('input[type="password"]')).toBeNull();
  vi.doUnmock("../src/book/pdf.ts");
});

it("opens a link relative to the page and stops the download when the reader goes away", async () => {
  const requests: { url: string; signal?: AbortSignal | null }[] = [];
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    requests.push({ url, signal: init?.signal });
    return new Promise(() => undefined);
  });
  await render(<PageturnReader url="/books/alice.epub" locale="en" />);
  expect(requests.map(({ url }) => url)).toEqual(["http://localhost:3000/books/alice.epub"]);
  expect(requests[0]!.signal!.aborted).toBe(false);
  await render(null);
  expect(requests[0]!.signal!.aborted).toBe(true);
});

const OPENING_MS = 10_000;

it("never shows the previous book under a new source", async () => {
  const shown: string[] = [];
  function Probe({ source }: { source: BookSource }) {
    const opening = useOpenBook(source, {});
    shown.push(`${source.fileName}: ${opening.status === "ready" ? opening.book.title : opening.status}`);
    return null;
  }
  const first = { file: new Blob(["one"]), fileName: "first.txt" };
  const second = { file: new Blob(["two"]), fileName: "second.txt" };
  await render(<Probe source={first} />);
  await until(() => expect(shown).toContain("first.txt: first"), OPENING_MS);
  await render(<Probe source={second} />);
  await until(() => expect(shown).toContain("second.txt: second"), OPENING_MS);
  expect(shown).not.toContain("second.txt: first");
  await render(<Probe source={{ book: { title: "Mine" } as Book, fileName: "own" }} />);
  expect(shown.at(-1)).toBe("own: Mine");
  expect(shown).not.toContain("own: opening");
}, 25_000);

it("finds the package a bundled module belongs to", () => {
  expect(
    packageRoot(
      "C:\\r\\node_modules\\.pnpm\\@xmldom+xmldom@0.8.15\\node_modules\\@xmldom\\xmldom\\lib\\dom.js",
    ),
  ).toBe("C:/r/node_modules/.pnpm/@xmldom+xmldom@0.8.15/node_modules/@xmldom/xmldom");
  expect(packageRoot("\0/r/node_modules/fflate/esm/browser.js?commonjs-proxy")).toBe(
    "/r/node_modules/fflate",
  );
  expect(packageRoot("/r/src/package/index.ts")).toBeNull();
});
