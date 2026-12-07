import { describe, expect, it } from "vitest";
import { scopeSelector } from "../src/book/sanitize.ts";

describe("scopeSelector", () => {
  it("maps the root elements onto the scope", () => {
    expect(scopeSelector("body", ".s")).toBe(".s");
    expect(scopeSelector("html body.calibre p", ".s")).toBe(".s p");
    expect(scopeSelector(":root > div", ".s")).toBe(".s div");
  });

  it("prefixes every selector in a list", () => {
    expect(scopeSelector("p.first, h1 + p", ".s")).toBe(".s p.first, .s h1 + p");
  });

  it("does not treat a class that starts with body as the root", () => {
    expect(scopeSelector(".bodytext", ".s")).toBe(".s .bodytext");
    expect(scopeSelector("bodytext", ".s")).toBe(".s bodytext");
  });
});
