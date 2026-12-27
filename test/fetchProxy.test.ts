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

describe("who the proxy answers", () => {
  const OWN = "https://pageturn.test/api/fetch?url=";
  const BOOK = "https://books.test/a.epub";

  function call(target: string, headers: Record<string, string> = {}, redirectTo?: string) {
    const download = vi.fn(async (_target: URL) =>
      redirectTo && download.mock.calls.length === 1
        ? new Response(null, { status: 302, headers: { location: redirectTo } })
        : new Response("body"),
    );
    vi.stubGlobal("fetch", download);
    const answered = handler(new Request(`${OWN}${encodeURIComponent(target)}`, { headers }));
    return { answered, download };
  }

  it("refuses other sites and opened addresses without downloading anything", async () => {
    for (const site of ["cross-site", "same-site", "none"]) {
      const { answered, download } = call(BOOK, { "Sec-Fetch-Site": site });
      expect((await answered).status, site).toBe(403);
      expect(download, site).not.toHaveBeenCalled();
    }
  });

  it("answers the app itself, also inside an embed on another site", async () => {
    const { answered } = call(BOOK, {
      "Sec-Fetch-Site": "same-origin",
      Referer: "https://pageturn.test/?embed=1",
    });
    expect((await answered).status).toBe(200);
    expect(await (await answered).text()).toBe("body");
  });

  it("answers a browser that does not send Sec-Fetch-Site", async () => {
    const { answered } = call(BOOK);
    expect((await answered).status).toBe(200);
  });

  it("does not let other origins read its answers", async () => {
    for (const [target, status] of [
      [BOOK, 200],
      ["http://localhost/a.epub", 400],
    ] as const) {
      const response = await call(target).answered;
      expect(response.status).toBe(status);
      expect(response.headers.has("access-control-allow-origin")).toBe(false);
    }
  });

  const OWN_ADDRESSES = [
    "https://pageturn.test/api/fetch?url=https%3A%2F%2Fbooks.test%2Fa.epub",
    "http://PAGETURN.test.:8080/a.epub",
    "https://pageturn-ebook-reader.vercel.app/api/fetch",
    "https://pageturn-ebook-reader-git-main-someone.vercel.app/a.epub",
  ];

  it("refuses its own address", async () => {
    for (const target of OWN_ADDRESSES) {
      const { answered, download } = call(target);
      expect((await answered).status, target).toBe(400);
      expect(download, target).not.toHaveBeenCalled();
    }
  });

  it("refuses a redirect to its own address", async () => {
    for (const target of OWN_ADDRESSES) {
      const { answered, download } = call(BOOK, {}, target);
      expect((await answered).status, target).toBe(400);
      expect(download, target).toHaveBeenCalledTimes(1);
    }
  });

  it("still downloads from hosts that only look like its own", async () => {
    for (const target of [
      "https://books.vercel.app/a.epub",
      "https://pageturn-ebook-reader.vercel.app.books.test/a.epub",
      "https://my-pageturn-ebook-reader.vercel.app/a.epub",
    ])
      expect((await call(target).answered).status, target).toBe(200);
  });
});
