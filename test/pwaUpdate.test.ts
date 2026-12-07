import { describe, expect, it } from "vitest";
import { canApplyUpdate } from "../src/pwaUpdate.ts";

describe("canApplyUpdate", () => {
  it("updates on the home, library and converter pages", () => {
    expect(canApplyUpdate({ hash: "", readerOpen: false })).toBe(true);
    expect(canApplyUpdate({ hash: "#/library", readerOpen: false })).toBe(true);
  });

  it("waits while a book is open", () => {
    expect(canApplyUpdate({ hash: "#/read/abc", readerOpen: false })).toBe(false);
    expect(canApplyUpdate({ hash: "", readerOpen: true })).toBe(false);
  });
});
