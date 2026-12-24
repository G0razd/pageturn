// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearDecorations, paintDecorations } from "../src/reader/decorations.ts";
import { isTextField } from "../src/reader/textField.ts";

let highlights: Map<string, string[]>;

beforeEach(() => {
  highlights = new Map();
  vi.stubGlobal("CSS", { highlights });
  vi.stubGlobal(
    "Highlight",
    class extends Array<string> {
      constructor(...ranges: Range[]) {
        super();
        for (const range of ranges) this.push(range.toString());
      }
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

const page = (text: string) => {
  const element = document.createElement("div");
  element.textContent = text;
  return element;
};

const painted = () =>
  Object.fromEntries(Array.from(highlights, ([name, texts]) => [name, Array.from(texts)]));

it("marks every span on every copy of its chapter", () => {
  const chapters = [[page("Alice fell")], [page("Mock Turtle"), page("Mock Turtle")]];
  const spans = [
    { unit: 1, start: 0, end: 4 },
    { unit: 0, start: 6, end: 10 },
    { unit: 1, start: 5, end: 11 },
  ];
  paintDecorations({ mark: spans }, (unit) => chapters[unit]!);
  expect(painted()).toEqual({ mark: ["Mock", "Turtle", "Mock", "Turtle", "fell"] });
});

it("removes a mark whose spans are gone and leaves the others", () => {
  const roots = () => [page("Alice fell")];
  const alice = [{ unit: 0, start: 0, end: 5 }];
  paintDecorations({ hit: alice, mark: alice }, roots);
  paintDecorations({ hit: [], mark: alice }, roots);
  expect(painted()).toEqual({ mark: ["Alice"] });
  clearDecorations(["mark"]);
  expect(painted()).toEqual({});
});

it("knows where typed letters belong to a field", () => {
  const box = document.createElement("div");
  box.innerHTML =
    '<input><select></select><p contenteditable="true"><b></b></p><i contenteditable="false"></i><button></button>';
  const isField = (selector: string) => isTextField(box.querySelector(selector));
  expect(["input", "select", "b", "i", "button"].map(isField)).toEqual([true, true, true, false, false]);
  expect(isTextField(window)).toBe(false);
});
