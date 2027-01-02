// @vitest-environment jsdom
import { strToU8 } from "fflate";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Book, PagedBook } from "../src/book/types.ts";
import { runExport } from "../src/export/runExport.ts";
import { setActiveLocale } from "../src/i18n/translate.ts";
import { useOpenBook, type BookSource, type Opening } from "../src/package/useOpenBook.ts";
import type { PluginReader } from "../src/plugins/types.ts";
import { textFixPlugin } from "../src/reader/textFixPlugin.tsx";
import { useCompletedBook } from "../src/reader/useCompletedBook.ts";
import { readAspects } from "../src/reader/usePageAspects.ts";
import { largePdf, servePdf } from "./partsServer.ts";
import { prepareNodePdf } from "./pdfFile.ts";
import { until } from "./until.ts";

const downloadBlob = vi.hoisted(() => vi.fn<(blob: Blob, name: string) => void>());
vi.mock("../src/export/download.ts", () => ({ downloadBlob, copyAllText: vi.fn() }));

const OPENING_MS = 10_000;
const SOURCE: BookSource = { url: "https://books.test/winter.pdf" };
const INTERRUPTED = "The download was interrupted. Try again.";
const DAMAGED = "This file is damaged or incomplete";

const padded = (source: string) => strToU8(source.replace("\n", `\n${"%\n".repeat(80_000)}`)).slice();
const PROTECTED_PDF = padded(`%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[4 0 R]/Count 1>>endobj
4 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj
trailer<</Size 5/Root 1 0 R/ID[<0123456789abcdef0123456789abcdef><0123456789abcdef0123456789abcdef>]/Encrypt<</Filter/Standard/V 1/R 2/O<4ddaf769c7bcf3573f2f01154077859c37371249a35e51e84539aa9419a22f61>/U<801e2ffbb32c82591f0af6426fedb5bca3a78055f59f084fa003daa5c7ffc06a>/P -4>>>>
%%EOF`);

let root: Root;
let pdf: Uint8Array<ArrayBuffer>;
let opening: Opening;
let opened: Book[];
let errors: string[];

function Probe({ source }: { source: BookSource }) {
  opening = useOpenBook(source, {
    onOpen: (book) => opened.push(book),
    onError: ({ message }) => errors.push(message),
  });
  return null;
}

beforeAll(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  await prepareNodePdf();
  pdf = await largePdf();
});

beforeEach(() => {
  setActiveLocale("en");
  downloadBlob.mockClear();
  opened = [];
  errors = [];
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

const open = () => act(async () => root.render(<Probe source={SOURCE} />));
const reaches = (status: Opening["status"]) => until(() => expect(opening.status).toBe(status), OPENING_MS);

it("is ready while the rest still arrives, and the original is saved whole", async () => {
  const server = servePdf(pdf);
  await open();
  await reaches("ready");
  const { book, file } = opening as Extract<Opening, { status: "ready" }>;
  const exporting = runExport(book, "pdf-original", { originalFile: file });
  await act(async () => server.sendRest());
  await exporting;
  const [blob] = downloadBlob.mock.calls[0]!;
  expect(new Uint8Array(await blob.arrayBuffer())).toEqual(pdf);
  expect(opening.status).toBe("ready");
  expect(opened).toHaveLength(1);
  expect(errors).toEqual([]);
});

it("says the download was interrupted when the connection is lost before the first page", async () => {
  const server = servePdf(pdf, { part: () => new Promise<Response>(() => undefined) });
  await open();
  await act(async () => server.cutConnection());
  await reaches("failed");
  expect(errors).toEqual([INTERRUPTED]);
  expect(opened).toEqual([]);
});

it("says so too when the connection is lost after the first page, and closes the book", async () => {
  const server = servePdf(pdf);
  await open();
  await reaches("ready");
  const { onPageError } = opening as Extract<Opening, { status: "ready" }>;
  const destroy = vi
    .spyOn(opened[0]!, "destroy")
    .mockImplementation(() => onPageError(new Error("Transport destroyed")));
  await act(async () => server.cutConnection());
  await reaches("failed");
  expect((opening as Extract<Opening, { status: "failed" }>).error.message).toBe(INTERRUPTED);
  expect(errors).toEqual([INTERRUPTED]);
  expect(destroy).toHaveBeenCalledOnce();
});

it("says a broken PDF is damaged", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const server = servePdf(padded("%PDF-1.4\nnothing"));
  await open();
  await act(async () => server.sendRest());
  await reaches("failed");
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain(DAMAGED);
  vi.restoreAllMocks();
});

it("opens a book that is only named like a PDF", async () => {
  const text = strToU8(`<html><body><p>${"The lantern burned. ".repeat(9000)}</p></body></html>`).slice();
  const server = servePdf(text);
  await open();
  await act(async () => server.sendRest());
  await reaches("ready");
  expect(opened[0]!.format).toBe("html");
});

it("asks for a password, asks again after a wrong one and opens", async () => {
  const server = servePdf(PROTECTED_PDF);
  await open();
  await act(async () => server.sendRest());
  const answer = async (wrong: boolean, password: string) => {
    await until(() => expect(opening).toMatchObject({ status: "locked", question: { wrong } }), OPENING_MS);
    act(() => (opening as Extract<Opening, { status: "locked" }>).question.answer(password));
  };
  await answer(false, "Lantern");
  await answer(true, "lantern");
  await reaches("ready");
  expect(opened).toHaveLength(1);
});

const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

const arriving = () => {
  let arrive!: () => void;
  const complete = new Promise<void>((resolve) => (arrive = resolve));
  const book = { kind: "paged", format: "pdf", toc: [], complete } as unknown as PagedBook;
  return { book, arrive };
};

it("exports the contents that came with the rest of the file", async () => {
  const { book, arrive } = arriving();
  Object.assign(book, {
    title: "Winter",
    author: "",
    pageCount: 1,
    pageText: async () => "The river froze.",
  });
  const exporting = runExport(book, "html");
  await pause();
  book.toc = [{ label: "Chapter of ice", target: { unit: 0 }, children: [] }];
  arrive();
  await exporting;
  expect(
    await downloadBlob.mock.calls[0]![0].arrayBuffer().then((data) => new TextDecoder().decode(data)),
  ).toContain("Chapter of ice");
});

it("does not save the original after the reader cancelled the wait", async () => {
  const { book, arrive } = arriving();
  const control = new AbortController();
  const exporting = runExport(book, "pdf-original", {
    originalFile: Promise.resolve(new Blob(["pdf"])),
    signal: control.signal,
  });
  control.abort(new Error("cancelled"));
  arrive();
  await expect(exporting).rejects.toThrow("cancelled");
  expect(downloadBlob).not.toHaveBeenCalled();
});

it("shows the contents and the text repair of a book that has just become complete", async () => {
  const { book, arrive } = arriving();
  const { Notice } = textFixPlugin.setup({ book } as unknown as PluginReader);
  function Page() {
    const [repairs, setRepairs] = useState(0);
    useCompletedBook(book, () => setRepairs(repairs + 1));
    return (
      <>
        <p>{`${book.toc.length} ${repairs}`}</p>
        {Notice && <Notice />}
      </>
    );
  }
  const shown = () => document.body.lastElementChild!;
  await act(async () => root.render(<Page />));
  expect(shown().textContent).toBe("0 0");
  book.toc = [{ label: "Winter", target: null, children: [] }];
  book.textFix = { fix: "marks", isEnabled: () => true, setEnabled: () => undefined };
  await act(async () => arrive());
  expect(shown().querySelector("p")!.textContent).toBe("1 1");
  expect(shown().querySelector("button")).not.toBeNull();
});

it("shows the contents of a complete book that needs no text repair", async () => {
  const { book, arrive } = arriving();
  function Contents() {
    useCompletedBook(book, () => undefined);
    return book.toc.map(({ label }) => label).join();
  }
  await act(async () => root.render(<Contents />));
  book.toc = [{ label: "Winter", target: null, children: [] }];
  await act(async () => arrive());
  expect(document.body.lastElementChild!.textContent).toBe("Winter");
});

it("measures the other pages only after the file has arrived", async () => {
  const { book, arrive } = arriving();
  const asked: number[] = [];
  const seen: number[][] = [];
  const pageAspect = (index: number) => {
    asked.push(index);
    return index ? 1.4 : 0.7;
  };
  const reading = readAspects(
    { pageCount: 2, pageAspect, complete: book.complete },
    () => false,
    (aspects) => seen.push(aspects),
  );
  await pause();
  expect(asked).toEqual([0]);
  expect(seen).toEqual([[0.7, 0.7]]);
  arrive();
  await reading;
  expect(seen).toEqual([
    [0.7, 0.7],
    [0.7, 1.4],
  ]);
});
