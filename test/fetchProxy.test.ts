import { afterEach, describe, expect, it, vi } from "vitest";
import handler from "../api/fetch.ts";
import { deriveFileName } from "../src/remote/fileName.ts";

afterEach(() => vi.unstubAllGlobals());

const POLICY = "sandbox; default-src 'none'";

async function answer(headers: Record<string, string>, target = "https://books.test/a.epub", method = "GET") {
  vi.stubGlobal("fetch", async () => new Response("body", { headers }));
  return handler(
    new Request(`https://pageturn.test/api/fetch?url=${encodeURIComponent(target)}`, { method }),
  );
}

describe("proxy answers", () => {
  it("are isolated downloads that keep the type and the body", async () => {
    const response = await answer({ "content-type": "text/html" });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-security-policy")).toBe(POLICY);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toBe("attachment");
    expect(response.headers.get("content-type")).toBe("text/html");
    expect(await response.text()).toBe("body");
  });

  it("are downloads whatever the host asks for, with its file name", async () => {
    for (const [sent, expected] of [
      ['inline; filename="a b.epub"', 'attachment; filename="a b.epub"'],
      ['inline; filename="a;  b.epub"', 'attachment; filename="a;  b.epub"'],
      ["INLINE", "attachment"],
      ["filename=a.epub", "attachment; filename=a.epub"],
      [
        "attachment; filename=a.epub; filename*=UTF-8''b.epub",
        "attachment; filename=a.epub; filename*=UTF-8''b.epub",
      ],
    ] as const) {
      const response = await answer({ "content-disposition": sent });
      expect(response.headers.get("content-disposition"), sent).toBe(expected);
    }
  });

  it("still give the reader the name of the book", async () => {
    const plain = await answer({ "content-type": "application/epub+zip" });
    expect(deriveFileName("https://books.test/a.epub", plain.headers.get("content-disposition"), null)).toBe(
      "a.epub",
    );
    const named = await answer({ "content-disposition": 'inline; filename="b.epub"' });
    expect(deriveFileName("https://books.test/a.epub", named.headers.get("content-disposition"), null)).toBe(
      "b.epub",
    );
  });

  it("carry the same policy when the link is refused", async () => {
    const response = await answer({}, "http://localhost/a.epub");
    expect(response.status).toBe(400);
    expect(response.headers.get("content-security-policy")).toBe(POLICY);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-disposition")).toBe("attachment");
  });
});
