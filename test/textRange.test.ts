// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { textRange } from "../src/reader/textRange.ts";

describe("textRange", () => {
  const root = () => {
    const div = document.createElement("div");
    div.innerHTML = "<p>Down the <em>Rabbit</em>-Hole</p><p>Alice</p>";
    return div;
  };

  it("spans text nodes across elements", () => {
    const element = root();
    const text = element.textContent!;
    const start = text.indexOf("the Rabbit-Hole");
    const range = textRange(element, start, start + "the Rabbit-Hole".length)!;
    expect(range.toString()).toBe("the Rabbit-Hole");
  });

  it("finds text in a later paragraph", () => {
    const element = root();
    const start = element.textContent!.indexOf("Alice");
    expect(textRange(element, start, start + 5)!.toString()).toBe("Alice");
  });

  it("returns null past the end", () => {
    expect(textRange(root(), 100, 105)).toBeNull();
  });
});
