// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "../src/App.tsx";
import type { ReflowBook } from "../src/book/types.ts";
import { onLaunch } from "../src/pwa.ts";
import type { Reader } from "../src/reader/Reader.tsx";
import type { TextRuleSet } from "../src/textRules/rules.ts";
import { useTextRules, type TextRulesState } from "../src/textRules/useTextRules.ts";
import { until } from "./until.ts";

const DAMAGED = "This file is damaged or incomplete";

const longerName: TextRuleSet = {
  id: "s1",
  name: "Longer name",
  language: "",
  scope: "all",
  enabled: true,
  rules: [{ find: "Jon", replace: "Jonathan", regex: false, caseSensitive: true }],
};

let rules: TextRulesState;

vi.mock("../src/pwa.ts", () => ({ onLaunch: vi.fn(), startedByNavigation: () => true }));
vi.mock("../src/library/start.ts", async (original) => ({
  ...(await original<typeof import("../src/library/start.ts")>()),
  splashRemaining: () => 0,
}));
vi.mock("../src/library/HeroBook.tsx", () => ({ HeroBook: () => null }));
vi.mock("../src/library/thumbnail.ts", () => ({ thumbnail: async () => undefined }));
vi.mock("../src/library/store.ts", async (original) => ({
  ...(await original<typeof import("../src/library/store.ts")>()),
  listBooks: async () => [],
  purgeExpired: async () => undefined,
  saveProgress: async () => undefined,
  saveBook: async (_file: Blob, name: string) => ({
    entry: { id: name, location: { unit: 0, progress: 0 } },
    kept: true,
  }),
}));
vi.mock("../src/textRules/store.ts", () => ({
  listRuleSets: async () => [longerName],
  saveRuleSet: async () => undefined,
  deleteRuleSet: async () => undefined,
}));
vi.mock("../src/reader/Reader.tsx", () => ({
  Reader: function FakeReader({ book, bookId, initial, onProgress, onBack, problem }: ReaderProps) {
    rules = useTextRules(book, bookId);
    return (
      <div id="reader" data-unit={initial.unit}>
        <p>{(book as ReflowBook).chapters[0]!.text}</p>
        <button id="read-on" onClick={() => onProgress({ unit: 50, progress: 0 }, 0.5, true)} />
        <button id="back" onClick={onBack} />
        {problem && (
          <div role="alert">
            {problem.text}
            <button id="close" onClick={problem.onClose} />
          </div>
        )}
      </div>
    );
  },
}));

type ReaderProps = ComponentProps<typeof Reader>;

let root: Root;

const click = (selector: string) =>
  act(async () => document.querySelector<HTMLButtonElement>(selector)!.click());
const alert = () => document.querySelector('[role="alert"]')?.textContent ?? null;
const text = () => document.querySelector("#reader p")?.textContent ?? null;
const reader = () => document.querySelector<HTMLElement>("#reader");

async function launch(content: string, name: string, check: () => void) {
  await act(async () => vi.mocked(onLaunch).mock.lastCall![0](new File([content], name)));
  await until(check);
}

const launchBook = (content: string, name: string, shown: string) =>
  launch(content, name, () => expect(text()).toBe(shown));

const launchDamaged = () =>
  launch("PK\x03\x04\x14\x00\x00\x00 cut off", "broken.epub", () => expect(alert()).toContain(DAMAGED));

async function goBack() {
  await click("#back");
  await until(() => expect(reader()).toBeNull());
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
      const source = new FileReader();
      source.onload = () => resolve(source.result as ArrayBuffer);
      source.readAsArrayBuffer(this);
    });
  };
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  window.location.hash = "#/home";
  document.body.innerHTML = '<div id="ui"></div>';
  root = createRoot(document.querySelector("#ui")!);
  await act(async () => root.render(<App />));
  await until(() => expect(document.querySelector('input[type="url"]')).not.toBeNull());
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps the reader's place and says over the book that the other file is damaged", async () => {
  await launchBook("Jon lit the lantern.", "first.txt", "Jonathan lit the lantern.");
  await click("#read-on");
  await launchDamaged();
  expect(reader()!.dataset.unit).toBe("50");

  await click("#close");
  expect(alert()).toBeNull();
  expect(reader()).not.toBeNull();
});

it("applies the text rules once after a failed open, and removing them gives the original text", async () => {
  await launchBook("Jon lit the lantern.", "first.txt", "Jonathan lit the lantern.");
  await launchDamaged();
  expect(text()).toBe("Jonathan lit the lantern.");
  await act(() => rules.remove(longerName));
  await until(() => expect(text()).toBe("Jon lit the lantern."));
});

it("leaves the message with the book when the reader goes back to the library", async () => {
  await launchBook("Jon lit the lantern.", "first.txt", "Jonathan lit the lantern.");
  await launchDamaged();
  await goBack();
  expect(alert()).toBeNull();
});

it("clears the message of the start page when the next file opens", async () => {
  await launchDamaged();
  await launchBook("Ann lit the lantern.", "second.txt", "Ann lit the lantern.");
  await goBack();
  expect(alert()).toBeNull();
});

it("shows the message on the start page when no book is open", async () => {
  await launchDamaged();
  expect(reader()).toBeNull();
});
