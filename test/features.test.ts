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
        "<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };" +
        'window.va("beforeSend", function (event) { return Object.assign({}, event, { url: event.url.split(/[?#]/)[0] }); });</script>' +
        '<script defer src="/_vercel/insights/script.js"></script></head><body></body></html>',
    );
  });

  it("reports a visit without the link or the id of the book being opened", () => {
    const script = /<script>(.*?)<\/script>/.exec(withVisitCounter(page, true))![1]!;
    const window: { vaq?: ArrayLike<unknown>[] } = {};
    new Function("window", script)(window);
    const [name, clean] = Array.from(window.vaq![0]!) as [string, (event: object) => object];
    expect(name).toBe("beforeSend");
    const url = "https://pageturn.test/?url=https%3A%2F%2Fa.test%2Fdraft.epub%3Ftoken%3Dsecret#/read/draft";
    expect({ ...clean({ type: "pageview", url }) }).toEqual({
      type: "pageview",
      url: "https://pageturn.test/",
    });
  });

  it("adds the counter only once", () => {
    const counted = withVisitCounter(page, true);
    expect(withVisitCounter(counted, true)).toBe(counted);
  });
});
