import { describe, expect, it } from "vitest";
import { parseConvertRoute } from "../src/convert/route.ts";

describe("parseConvertRoute", () => {
  it("is null for other routes", () => {
    expect(parseConvertRoute("")).toBeNull();
    expect(parseConvertRoute("#/")).toBeNull();
    expect(parseConvertRoute("#/library")).toBeNull();
    expect(parseConvertRoute("#/read/abc")).toBeNull();
    expect(parseConvertRoute("#/converter")).toBeNull();
  });

  it("accepts the bare route", () => {
    expect(parseConvertRoute("#/convert")).toEqual({ from: null, to: null });
    expect(parseConvertRoute("#/convert/")).toEqual({ from: null, to: null });
  });

  it("reads from and to", () => {
    expect(parseConvertRoute("#/convert?from=mobi&to=epub")).toEqual({ from: "mobi", to: "epub" });
    expect(parseConvertRoute("#/convert?to=md&from=azw3")).toEqual({ from: "azw3", to: "md" });
  });

  it("lowercases values", () => {
    expect(parseConvertRoute("#/convert?from=PDF&to=TXT")).toEqual({ from: "pdf", to: "txt" });
  });

  it("drops an unknown target and a malformed source", () => {
    expect(parseConvertRoute("#/convert?from=a/b&to=docx")).toEqual({ from: null, to: null });
    expect(parseConvertRoute("#/convert?from=toolongext&to=pdf")).toEqual({ from: null, to: "pdf" });
  });

  it("reads each target", () => {
    for (const to of ["epub", "pdf", "txt", "md", "html"])
      expect(parseConvertRoute(`#/convert?to=${to}`)?.to).toBe(to);
  });
});
