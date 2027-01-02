import { describe, expect, it } from "vitest";
import { textSizes } from "../src/book/textScale.ts";

const textScale = (html: string, body: string) => textSizes(html, body, false).textScale;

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

describe("the rem of a book", () => {
  it("is the html size, counted from the text size of the book", () => {
    expect(textSizes("", "", true)).toEqual({ textScale: 1, rem: 1 });
    expect(textSizes("62.5%", "1.6rem", true)).toEqual({ textScale: 1, rem: 0.625 });
    expect(textSizes("125%", "", true)).toEqual({ textScale: 1.25, rem: 1 });
    expect(textSizes("", "20px", true)).toEqual({ textScale: 1.25, rem: 0.8 });
  });

  it("leaves the text at its usual size when a tiny html size is only there to count rem from", () => {
    expect(textSizes("62.5%", "", true)).toEqual({ textScale: 1, rem: 0.625 });
    expect(textSizes("62.5%", "", false).textScale).toBe(0.7);
    expect(textSizes("62.5%", "1rem", true).textScale).toBe(0.7);
    expect(textSizes("75%", "", true).textScale).toBe(0.75);
  });
});
