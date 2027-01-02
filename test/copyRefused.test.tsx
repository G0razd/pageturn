// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Book } from "../src/book/types.ts";
import { ExportPanel } from "../src/export/ExportPanel.tsx";
import { copyText, runExport } from "../src/export/runExport.ts";
import { useExport } from "../src/export/useExport.ts";
import { LOCALES, type Locale } from "../src/i18n/locales.ts";
import { MESSAGES } from "../src/i18n/messages/all.ts";
import { until } from "./until.ts";

const pageText = vi.fn<(page: number) => Promise<string>>();
const writeText = vi.fn<(text: string) => Promise<void>>();
const book = {
  kind: "paged",
  format: "pdf",
  title: "Dune",
  author: "",
  pageCount: 2,
  toc: [],
  pageText,
} as unknown as Book;

let root: Root;

function Panel() {
  const { state, start, cancel } = useExport();
  return (
    <ExportPanel
      formats={["copy"]}
      pagesOnly={false}
      state={state}
      onRun={(format) => start(format, (context) => runExport(book, format, context))}
      onCancel={cancel}
      onCopy={(text) => start("copy", () => copyText(text))}
    />
  );
}

const button = (label: string) =>
  [...document.querySelectorAll("button")].find((candidate) => candidate.textContent === label);
const click = (label: string) => act(() => button(label)!.click());
const message = (role: string) =>
  document.querySelector(`[role="${role}"] p, p[role="${role}"]`)?.textContent;
const refuse = () => writeText.mockRejectedValueOnce(new DOMException("no click", "NotAllowedError"));

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  pageText.mockReset().mockImplementation(async (page) => `Sand on page ${page + 1}.`);
  writeText.mockReset().mockResolvedValue();
  vi.stubGlobal("navigator", { languages: ["en"], language: "en", clipboard: { writeText } });
  document.execCommand = () => false;
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.body.firstElementChild!);
  act(() => root.render(<Panel />));
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it("keeps the text of a refused copy and writes it on a new click", async () => {
  refuse();
  click("Copy all text");
  await until(() =>
    expect(message("alert")).toBe("Your browser blocked the copy. The text is ready: press “Copy”."),
  );
  const reads = pageText.mock.calls.length;
  click("Copy");
  expect(writeText).toHaveBeenCalledTimes(2);
  expect(writeText.mock.lastCall![0]).toContain("Sand on page 2.");
  await until(() => expect(message("status")).toBe("All text copied to the clipboard."));
  expect(pageText).toHaveBeenCalledTimes(reads);
  expect(button("Copy")).toBeUndefined();
});

it("keeps the button when the browser refuses again", async () => {
  refuse();
  refuse();
  click("Copy all text");
  await until(() => expect(button("Copy")).toBeDefined());
  click("Copy");
  await until(() => expect(button("Copy")).toBeDefined());
  expect(writeText).toHaveBeenCalledTimes(2);
  click("Copy");
  await until(() => expect(message("status")).toBe("All text copied to the clipboard."));
});

it("still reports another problem as a failed export", async () => {
  pageText.mockRejectedValue(new Error("damaged page"));
  click("Copy all text");
  await until(() => expect(message("alert")).toBe("Could not export: damaged page"));
  expect(button("Copy")).toBeUndefined();
});

it.each(LOCALES.map(({ code }) => code))("names the button as it is labelled in %s", (code: Locale) => {
  expect(MESSAGES[code]["export.copyReady"]).toContain(MESSAGES[code]["share.copy"]);
});
