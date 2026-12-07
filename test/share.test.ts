import { describe, expect, it } from "vitest";
import { buildEmbedCode, buildEmbedUrl, buildShareUrl, parseLaunchParams } from "../src/share/links.ts";

const ORIGIN = "https://pageturn-ebook-reader.vercel.app";
const BOOK = "https://example.com/books/a b.epub?x=1&y=2";

describe("buildShareUrl", () => {
  it("encodes the source and appends the position", () => {
    expect(buildShareUrl(ORIGIN, BOOK, { unit: 4, progress: 0.2504 })).toBe(
      `${ORIGIN}/?url=https%3A%2F%2Fexample.com%2Fbooks%2Fa%20b.epub%3Fx%3D1%26y%3D2&at=4.250`,
    );
  });

  it("omits the position when none is given", () => {
    expect(buildShareUrl(ORIGIN, "https://e.com/a.pdf")).toBe(`${ORIGIN}/?url=https%3A%2F%2Fe.com%2Fa.pdf`);
  });
});

describe("buildEmbedUrl and buildEmbedCode", () => {
  it("marks the link as embedded", () => {
    expect(buildEmbedUrl(ORIGIN, "https://e.com/a.pdf")).toBe(
      `${ORIGIN}/?url=https%3A%2F%2Fe.com%2Fa.pdf&embed=1`,
    );
  });

  it("writes a ready iframe with an escaped title", () => {
    expect(buildEmbedCode(ORIGIN, "https://e.com/a.pdf", 'Tom "Sawyer" <1>')).toBe(
      `<iframe src="${ORIGIN}/?url=https%3A%2F%2Fe.com%2Fa.pdf&amp;embed=1" style="width:100%;height:600px;border:0" allow="fullscreen" loading="lazy" title="Tom &quot;Sawyer&quot; &lt;1&gt;"></iframe>`,
    );
  });
});

describe("parseLaunchParams", () => {
  it("reads the query form", () => {
    expect(parseLaunchParams("?url=https%3A%2F%2Fe.com%2Fa.epub&at=3.500", "")).toEqual({
      url: "https://e.com/a.epub",
      at: { unit: 3, progress: 0.5 },
      embed: false,
    });
  });

  it("reads the hash form", () => {
    expect(parseLaunchParams("", "#/open?url=https%3A%2F%2Fe.com%2Fa.epub&embed=1")).toEqual({
      url: "https://e.com/a.epub",
      at: null,
      embed: true,
    });
  });

  it("round-trips what buildShareUrl writes", () => {
    const link = new URL(buildShareUrl(ORIGIN, BOOK, { unit: 12, progress: 1 }));
    expect(parseLaunchParams(link.search, link.hash)).toEqual({
      url: new URL(BOOK).href,
      at: { unit: 12, progress: 1 },
      embed: false,
    });
  });

  it("ignores a malformed or out-of-range position", () => {
    expect(parseLaunchParams("?url=https%3A%2F%2Fe.com%2Fa.pdf&at=abc", "")?.at).toBeNull();
    expect(parseLaunchParams("?url=https%3A%2F%2Fe.com%2Fa.pdf&at=2.5000", "")?.at).toEqual({
      unit: 2,
      progress: 1,
    });
  });

  it("returns null without a usable http(s) url", () => {
    expect(parseLaunchParams("", "")).toBeNull();
    expect(parseLaunchParams("?url=javascript%3Aalert(1)", "")).toBeNull();
    expect(parseLaunchParams("?url=not-a-url", "#/read/abc")).toBeNull();
  });

  it("prefers the hash route over the query", () => {
    expect(
      parseLaunchParams("?url=https%3A%2F%2Fa.com%2F1.pdf", "#/open?url=https%3A%2F%2Fb.com%2F2.pdf")?.url,
    ).toBe("https://b.com/2.pdf");
  });
});
