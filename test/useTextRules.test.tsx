// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { ReflowBook } from "../src/book/types.ts";
import type { TextRuleSet } from "../src/textRules/rules.ts";
import { useTextRules, type TextRulesState } from "../src/textRules/useTextRules.ts";

const doubled: TextRuleSet = {
  id: "s1",
  name: "Doubled",
  language: "",
  scope: "all",
  enabled: true,
  rules: [{ find: "a", replace: "aa", regex: false, caseSensitive: true }],
};

vi.mock("../src/textRules/store.ts", () => ({
  listRuleSets: () => Promise.resolve([doubled]),
  saveRuleSet: () => Promise.resolve(),
  deleteRuleSet: () => Promise.resolve(),
}));

it("gives a text change the text without the reader's rules and applies them once after it", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const chapter = (text: string) => ({ title: "", html: `<p>${text}</p>`, text });
  const book = {
    kind: "reflow",
    title: "",
    author: "",
    toc: [],
    chapters: [chapter("bar"), chapter("bat")],
  } as unknown as ReflowBook;
  let rules!: TextRulesState;
  function Probe() {
    rules = useTextRules(book, undefined);
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  await act(() => new Promise((resolve) => setTimeout(resolve)));
  expect(rules.loaded).toBe(true);
  const texts = () => book.chapters.map(({ text }) => text);
  expect(texts()).toEqual(["baar", "baat"]);

  const seen: string[][] = [];
  act(() =>
    rules.changeBase(() => {
      seen.push(texts());
      book.chapters = [chapter("car"), book.chapters[1]!];
    }),
  );
  expect(seen).toEqual([["bar", "bat"]]);
  expect(texts()).toEqual(["caar", "baat"]);

  act(() => root.render(null));
  expect(texts()).toEqual(["car", "bat"]);
  act(() => root.render(<Probe />));
  await act(() => new Promise((resolve) => setTimeout(resolve)));
  expect(texts()).toEqual(["caar", "baat"]);

  await act(() => rules.remove("s1"));
  expect(texts()).toEqual(["car", "bat"]);
  act(() => root.unmount());
});
