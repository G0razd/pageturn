import { describe, expect, it } from "vitest";
import { textScale } from "../src/book/textScale.ts";

describe("textScale", () => {
  it("is 1 when the book sets no size of its own or one we cannot read", () => {
    expect(textScale("", "")).toBe(1);
    expect(textScale("", "calc(1em + 2px)")).toBe(1);
  });

  it("reads the units books use", () => {
    expect(textScale("", "18px")).toBe(1.13);
    expect(textScale("", "11pt")).toBe(0.92);
    expect(textScale("", "120%")).toBe(1.2);
    expect(textScale("", "0.9em")).toBe(0.9);
    expect(textScale("", "large")).toBe(1.13);
    expect(textScale("", "smaller")).toBe(0.83);
  });

  it("counts the body size from the html size", () => {
    expect(textScale("62.5%", "1.6rem")).toBe(1);
    expect(textScale("125%", "")).toBe(1.25);
    expect(textScale("150%", "80%")).toBe(1.2);
  });

  it("stays in the range of the text size setting", () => {
    expect(textScale("", "4px")).toBe(0.7);
    expect(textScale("", "60px")).toBe(2);
  });
});
