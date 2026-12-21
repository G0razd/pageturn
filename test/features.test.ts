import { describe, expect, it } from "vitest";
import { featureOn } from "../src/features/flags.ts";
import { withVisitCounter } from "../src/features/visitCounter.ts";

const page = "<html><head><title>Pageturn</title></head><body></body></html>";

describe("featureOn", () => {
  it("is on only for the exact value on", () => {
    expect(featureOn("on")).toBe(true);
    for (const value of [undefined, "", "off", "true", "1", "ON"])
      expect(featureOn(value), value).toBe(false);
  });
});

describe("withVisitCounter", () => {
  it("leaves the page untouched when the flag is off", () => {
    expect(withVisitCounter(page, false)).toBe(page);
  });

  it("adds the cookieless counter at the end of the head when the flag is on", () => {
    expect(withVisitCounter(page, true)).toBe(
      "<html><head><title>Pageturn</title>" +
        "<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>" +
        '<script defer src="/_vercel/insights/script.js"></script></head><body></body></html>',
    );
  });

  it("adds the counter only once", () => {
    const counted = withVisitCounter(page, true);
    expect(withVisitCounter(counted, true)).toBe(counted);
  });
});
