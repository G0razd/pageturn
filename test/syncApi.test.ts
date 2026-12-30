import { afterEach, expect, it, vi } from "vitest";
import { errorCode, syncApi } from "../src/sync/api.ts";

const api = syncApi("https://sync.example");

const answering = (status: number, body: string) => {
  const call = vi.fn(async (_url: string, _options: RequestInit) => new Response(body, { status }));
  vi.stubGlobal("fetch", call);
  return call;
};

const failure = (call: Promise<unknown>) => call.then(() => "none", errorCode);

afterEach(() => vi.unstubAllGlobals());

it("sends the token in a header and never cookies or the page address", async () => {
  const call = answering(200, '{"cursor":1,"now":2,"books":[]}');
  expect(await api.sync("secret", 4, [])).toEqual({ cursor: 1, now: 2, books: [] });
  const [url, options] = call.mock.calls[0]!;
  expect(url).toBe("https://sync.example/v1/sync");
  expect(options).toMatchObject({
    method: "POST",
    body: '{"since":4,"books":[]}',
    headers: { Authorization: "Bearer secret" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
});

it("tells the reasons of a refusal apart", async () => {
  answering(400, '{"error":"wrong-code"}');
  expect(await failure(api.confirmCode("r", "1"))).toBe("wrong-code");
  answering(500, "<html>");
  expect(await failure(api.confirmCode("r", "1"))).toBe("failed");
  answering(200, "<html>");
  expect(await failure(api.confirmCode("r", "1"))).toBe("failed");
  vi.stubGlobal("fetch", async () => Promise.reject(new TypeError("Failed to fetch")));
  expect(await failure(api.confirmCode("r", "1"))).toBe("offline");
});
