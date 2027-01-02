// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { PagedBook, ReflowBook } from "../src/book/types.ts";
import { withTitle } from "../src/book/withTitle.ts";
import { PageturnReader, type PageturnReaderProps } from "../src/package/PageturnReader.tsx";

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
