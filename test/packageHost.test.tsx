// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PagedBook, ReflowBook } from "../src/book/types.ts";
import { withTitle } from "../src/book/withTitle.ts";
import { I18nProvider } from "../src/i18n/I18nProvider.tsx";
import { PageturnReader, type PageturnReaderProps } from "../src/package/PageturnReader.tsx";
import { useOpenBook } from "../src/package/useOpenBook.ts";
import { Reader } from "../src/reader/Reader.tsx";
import { SettingsProvider } from "../src/reader/SettingsProvider.tsx";
import { prepareBlobs } from "./blobs.ts";
import { until } from "./until.ts";

let root: Root;

const ui = () => document.querySelector("#ui")!;
const onError = vi.fn<(error: Error) => void>();

function pagedBook(broken: number[], failure = new Error("damaged page")) {
  const drawn: number[] = [];
  const book = {
    kind: "paged",
    format: "pdf",
    title: "katalog.qxd",
    author: "",
    pageCount: 4,
    toc: [],
    pageText: async () => "",
    pageAspect: async (index: number) => {
      if (broken.includes(index)) throw failure;
      return 0.7;
    },
    renderPage: async (index: number) => void drawn.push(index),
    destroy: () => undefined,
  } satisfies PagedBook as PagedBook;
  return { book, drawn };
}

const show = (book: PagedBook, props: Partial<PageturnReaderProps> = {}) =>
  act(async () =>
    root.render(
      <PageturnReader
        book={book}
        locale="en"
        settings={{ view: "scroll" }}
        onError={onError}
        plugins={[]}
        {...props}
      />,
    ),
  );

const shownTitle = () => ui().querySelector(".pt-title strong")!.textContent;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  onError.mockClear();
  const define = (name: string, value: number) =>
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
  define("clientWidth", 1000);
  define("clientHeight", 700);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      private readonly seen: (entries: { target: Element; isIntersecting: boolean }[]) => void;
      constructor(seen: (entries: { target: Element; isIntersecting: boolean }[]) => void) {
        this.seen = seen;
      }
      observe(target: Element) {
        queueMicrotask(() => this.seen([{ target, isIntersecting: true }]));
      }
      disconnect() {}
    },
  );
  document.body.innerHTML = '<div id="ui"></div>';
  root = createRoot(ui());
});

afterEach(() => {
  act(() => root.unmount());
  for (const name of ["clientWidth", "clientHeight"])
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("shows the host's title as it was written, and the file's own without one", async () => {
  const { book } = pagedBook([]);
  await show(book, { title: "Jean-Pierre-Luc_2026" });
  expect(shownTitle()).toBe("Jean-Pierre-Luc_2026");
  await show(book);
  expect(shownTitle()).toBe("katalog.qxd");
});

it("gives a book the host's title and passes every other change on to the book itself", () => {
  const book = { title: "katalog.qxd", author: "", toc: [] } as unknown as ReflowBook;
  const titled = withTitle(book, "Catalogue");
  Object.assign(titled, { title: "fixed", author: "Ann" });
  book.toc = [{ label: "One", target: null, children: [] }];
  expect({ ...titled }).toEqual({
    title: "Catalogue",
    author: "Ann",
    toc: [{ label: "One", target: null, children: [] }],
  });
  expect(book).toMatchObject({ title: "katalog.qxd", author: "Ann" });
  expect(withTitle(book, undefined)).toBe(book);
});

it("draws the book flat only when the host asks for it", async () => {
  const { book } = pagedBook([]);
  const isFlat = () => ui().querySelector(".pt-reader")!.classList.contains("shadow-off");
  await show(book);
  expect(isFlat()).toBe(false);
  await show(book, { shadow: false });
  expect(isFlat()).toBe(true);
});

it.each(["scroll", "book"] as const)(
  "tells the host once about failed pages and keeps reading in %s view",
  async (view) => {
    const { book, drawn } = pagedBook([1, 2]);
    await show(book, { settings: { view } });
    await until(() => expect(onError).toHaveBeenCalled());
    await until(() => expect(drawn).toContain(0));
    drawn.length = 0;
    await show(book, { settings: { view: view === "book" ? "scroll" : "book" } });
    await until(() => expect(drawn).toContain(0));
    expect(onError.mock.calls.map(([{ message }]) => message)).toEqual(["damaged page"]);
    expect(ui().querySelector('[role="alert"]')).toBeNull();
  },
);

it.each(["scroll", "book"] as const)(
  "shows the other pages when page 1 is damaged in %s view",
  async (view) => {
    const { book, drawn } = pagedBook([0]);
    await show(book, { settings: { view } });
    await until(() => expect(drawn).toContain(1));
    expect(onError).toHaveBeenCalledOnce();
  },
);

it("does not report a page that was still being drawn when the reader went away", async () => {
  const { book } = pagedBook([]);
  let fail!: (failure: Error) => void;
  const renderPage = vi.fn<() => Promise<void>>(() => new Promise((_, reject) => (fail = reject)));
  await show({ ...book, pageCount: 1, renderPage });
  await until(() => expect(renderPage).toHaveBeenCalledOnce());
  await act(async () => root.render(null));
  await act(async () => fail(new Error("Transport destroyed")));
  expect(onError).not.toHaveBeenCalled();
});

it("reports the failed pages of a book opened from a file through onError", async () => {
  let pageFails: ((failure: unknown) => void) | undefined;
  const file = new Blob(["The lantern burned."]);
  prepareBlobs();
  function Probe() {
    const opening = useOpenBook({ file, fileName: "lantern.txt" }, { onError });
    if (opening.status === "ready") pageFails = opening.onPageError;
    return null;
  }
  await act(async () => root.render(<Probe />));
  await until(() => expect(pageFails).toBeDefined(), 10_000);
  pageFails!("page 3");
  pageFails!("page 4");
  expect(onError.mock.calls.map(([{ message }]) => message)).toEqual(["page 3"]);
}, 15_000);

it("leaves the one <main> to the host page, and keeps it in the app", async () => {
  await act(async () => root.render(<PageturnReader locale="en" settings={{ view: "scroll" }} />));
  expect(ui().querySelector("div.pt-stage")).not.toBeNull();
  expect(ui().querySelector("main")).toBeNull();
  const { book } = pagedBook([]);
  await show(book);
  expect(ui().querySelector("div.pt-stage .pt-pdf-scroll")).not.toBeNull();
  expect(ui().querySelector("main")).toBeNull();
  await act(async () =>
    root.render(
      <I18nProvider locale="en">
        <SettingsProvider settings={{ view: "scroll" }}>
          <Reader book={book} initial={{ unit: 0, progress: 0 }} plugins={[]} onProgress={() => undefined} />
        </SettingsProvider>
      </I18nProvider>,
    ),
  );
  expect(ui().querySelectorAll("main.pt-stage")).toHaveLength(1);
});
