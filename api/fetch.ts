import { MAX_REMOTE_BYTES, allowedUrl } from "../src/remote/allowedUrl.ts";

export const config = { runtime: "edge" };

const MAX_REDIRECTS = 5;
const PASSED_HEADERS = ["content-type", "content-disposition"];

const fail = (status: number, message: string) =>
  new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Access-Control-Allow-Origin": "*" },
  });

const resolve = (location: string, base: URL) => {
  try {
    return new URL(location, base).href;
  } catch {
    return "";
  }
};

const limitBytes = (limit: number) => {
  let seen = 0;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      seen += chunk.byteLength;
      if (seen > limit) controller.error(new Error("too large"));
      else controller.enqueue(chunk);
    },
  });
};

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "GET") return fail(405, "Only GET is supported.");
  let target = allowedUrl(new URL(req.url).searchParams.get("url") ?? "");
  if (!target) return fail(400, "This link is not allowed.");

  let upstream: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    try {
      upstream = await fetch(target, { redirect: "manual", headers: { Accept: "*/*" } });
    } catch {
      return fail(502, "The host could not be reached.");
    }
    if (upstream.status < 300 || upstream.status >= 400) break;
    const location = upstream.headers.get("location");
    await upstream.body?.cancel();
    const next = location ? allowedUrl(resolve(location, target)) : null;
    if (!next) return fail(400, "The link redirects somewhere that is not allowed.");
    target = next;
    upstream = null;
  }
  if (!upstream) return fail(508, "Too many redirects.");
  if (!upstream.ok) {
    await upstream.body?.cancel();
    return fail(upstream.status, `The host answered with HTTP ${upstream.status}.`);
  }

  const declared = Number(upstream.headers.get("content-length"));
  if (declared > MAX_REMOTE_BYTES) {
    await upstream.body?.cancel();
    return fail(413, "The file is larger than 100 MB.");
  }

  const headers = new Headers({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Expose-Headers": "Content-Length, Content-Disposition",
    "Cache-Control": "public, max-age=3600",
  });
  for (const name of PASSED_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (declared > 0 && !upstream.headers.get("content-encoding"))
    headers.set("Content-Length", String(declared));
  return new Response(upstream.body?.pipeThrough(limitBytes(MAX_REMOTE_BYTES)) ?? null, { headers });
}
