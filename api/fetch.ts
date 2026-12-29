import { MAX_REMOTE_BYTES, allowedUrl } from "../src/remote/allowedUrl";
import { calledByAnotherSite, isOwnAddress } from "../src/remote/proxyAccess";
import { isRemovedBook } from "../src/remote/removedBooks";

export const config = { runtime: "edge" };

const MAX_REDIRECTS = 5;
const DOWNLOAD_ONLY_HEADERS = {
  "Content-Security-Policy": "sandbox; default-src 'none'",
  "X-Content-Type-Options": "nosniff",
};

const asAttachment = (disposition: string | null) => {
  const parameters = (disposition ?? "").replace(/^[^;=]*(?:;|$)/, "").trim();
  return parameters ? `attachment; ${parameters}` : "attachment";
};

const fail = (status: number, message: string) =>
  new Response(message, {
    status,
    headers: {
      ...DOWNLOAD_ONLY_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": "attachment",
    },
  });

const resolve = (location: string, base: URL) => {
  try {
    return new URL(location, base).href;
  } catch {
    return "";
  }
};

const downloadable = (raw: string, proxy: URL) => {
  const url = allowedUrl(raw);
  return url && !isOwnAddress(url, proxy) ? url : null;
};

const removed = () => fail(410, "This book is no longer available here.");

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
  if (calledByAnotherSite(req.headers))
    return fail(403, "Only Pageturn itself can download through this address.");
  const proxy = new URL(req.url);
  const requested = downloadable(proxy.searchParams.get("url") ?? "", proxy);
  if (!requested) return fail(400, "This link is not allowed.");
  if (isRemovedBook(requested)) return removed();

  let target: URL = requested;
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
    const next = location ? downloadable(resolve(location, target), proxy) : null;
    if (!next) return fail(400, "The link redirects somewhere that is not allowed.");
    if (isRemovedBook(next)) return removed();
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
    ...DOWNLOAD_ONLY_HEADERS,
    "Cache-Control": "public, max-age=3600",
    "Content-Disposition": asAttachment(upstream.headers.get("content-disposition")),
  });
  const contentType = upstream.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);
  if (declared > 0 && !upstream.headers.get("content-encoding"))
    headers.set("Content-Length", String(declared));
  return new Response(upstream.body?.pipeThrough(limitBytes(MAX_REMOTE_BYTES)) ?? null, { headers });
}
