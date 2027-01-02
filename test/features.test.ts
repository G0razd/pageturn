import { describe, expect, it } from "vitest";
import { featureOn } from "../src/features/flags.ts";
import { withVisitCounter } from "../src/features/visitCounter.ts";
import { parseLaunchParams } from "../src/share/links.ts";

const page = "<html><head><title>Pageturn</title></head><body></body></html>";
const ORIGIN = "https://pageturn.test";
const BOOK = "url=https%3A%2F%2Fa.test%2Fdraft.epub%3Ftoken%3Dsecret";

function reportedVisit(address: string) {
  const script = /<script>([^]*?)<\/script>/.exec(withVisitCounter(page, true))![1]!;
  const window: { vaq?: ArrayLike<unknown>[] } = {};
  new Function("window", script)(window);
  const [name, clean] = Array.from(window.vaq![0]!) as [string, (event: object) => object | null];
  expect(name).toBe("beforeSend");
  return clean({ type: "pageview", url: `${ORIGIN}${address}` });
}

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
    const counted = withVisitCounter(page, true);
    expect(counted).toMatch(/^<html><head><title>Pageturn<\/title><script>window\.va = /);
    expect(counted).toMatch(
      /<\/script><script defer src="\/_vercel\/insights\/script\.js"><\/script><\/head><body><\/body><\/html>$/,
    );
  });

  it.each([
    ["the start page", "/"],
    ["a shared link", `/?${BOOK}`],
    ["a shared link that says it is no embed", `/?${BOOK}&embed=0`],
    ["a link in the hash", `/#/open?${BOOK}`],
    ["a link in the hash that wins over an embed in the query", `/?${BOOK}&embed=1#/open?${BOOK}`],
    ["a book of the library", "/#/read/draft"],
    ["a book of the library behind an embed link", `/?${BOOK}&embed=1#/read/draft`],
    ["an embed without a book, which shows the start page", "/?embed=1"],
  ])("reports %s without the link or the id of the book", (_, address) => {
    expect(
      parseLaunchParams(new URL(address, ORIGIN).search, new URL(address, ORIGIN).hash)?.embed ?? false,
    ).toBe(false);
    expect(reportedVisit(address)).toEqual({ type: "pageview", url: "https://pageturn.test/" });
  });

  it.each([
    ["the offered embed code", `/?${BOOK}&embed=1`],
    ["an embed at a place in the book", `/?embed=1&${BOOK}&at=3.500`],
    ["an embed in the hash", `/#/open?${BOOK}&embed=1`],
    ["an embed whose link cannot be opened", "/?url=nonsense&embed=1"],
    ["an embed after a jump inside the book", `/?${BOOK}&embed=1#note-1`],
  ])("reports nothing for %s", (_, address) => {
    expect(parseLaunchParams(new URL(address, ORIGIN).search, new URL(address, ORIGIN).hash)?.embed).toBe(
      true,
    );
    expect(reportedVisit(address)).toBeNull();
  });

  it("adds the counter only once", () => {
    const counted = withVisitCounter(page, true);
    expect(withVisitCounter(counted, true)).toBe(counted);
  });
});
