import { MOBI } from "foliate-js/mobi.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Mobi } from "../src/book/mobi.ts";

const decodedAs = (version: number) => {
  vi.spyOn(MOBI.prototype, "decode").mockReturnValue("a<br></br>b");
  const mobi = new Mobi({ unzlib: (data) => data });
  mobi.headers = { mobi: { version } };
  return mobi.decode(new Uint8Array());
};

afterEach(() => vi.restoreAllMocks());

describe("Mobi", () => {
  it("reads <br></br> as one break in a MOBI6 book", () => {
    expect(decodedAs(6)).toBe("a<br>b");
  });

  it("leaves the markup of a KF8 book as it is", () => {
    expect(decodedAs(8)).toBe("a<br></br>b");
  });
});
