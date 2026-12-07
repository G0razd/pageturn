import { MAX_REMOTE_BYTES, parseHttpUrl } from "./allowedUrl.ts";
import { deriveFileName } from "./fileName.ts";

export interface FetchedBook {
  blob: Blob;
  name: string;
}

const tooLarge = () => new Error("This file is larger than 100 MB, which is the limit for links.");

function httpErrorMessage(status: number) {
  if (status === 404 || status === 410) return "The link was not found (HTTP 404).";
  if (status === 413) return tooLarge().message;
  if (status === 400 || status === 403 || status === 401)
    return `The host refused the download (HTTP ${status}).`;
  return `The download failed (HTTP ${status}).`;
}

async function readBody(response: Response, onProgress: (loaded: number, total: number | null) => void) {
  const declared = Number(response.headers.get("content-length"));
  const total = declared > 0 ? declared : null;
  if (total && total > MAX_REMOTE_BYTES) throw tooLarge();
  const reader = response.body?.getReader();
  if (!reader) return response.blob();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value as Uint8Array<ArrayBuffer>);
    loaded += value.byteLength;
    if (loaded > MAX_REMOTE_BYTES) {
      void reader.cancel();
      throw tooLarge();
    }
    onProgress(loaded, total);
  }
  return new Blob(chunks);
}

async function request(url: string) {
  try {
    return await fetch(url);
  } catch {
    return fetch(`/api/fetch?url=${encodeURIComponent(url)}`);
  }
}

export async function fetchBook(
  rawUrl: string,
  onProgress: (loaded: number, total: number | null) => void,
): Promise<FetchedBook> {
  const url = parseHttpUrl(rawUrl);
  if (!url) throw new Error("Enter a link that starts with http:// or https://.");
  let response: Response;
  try {
    response = await request(url.href);
  } catch (failure) {
    throw new Error("The link could not be reached. Check the address and your connection.", {
      cause: failure,
    });
  }
  if (!response.ok) throw new Error(httpErrorMessage(response.status));
  const contentType = response.headers.get("content-type");
  if (/^text\/html/i.test(contentType ?? ""))
    throw new Error("That link is a web page, not an e-book file (EPUB, MOBI, AZW3 or PDF).");
  let blob: Blob;
  try {
    blob = await readBody(response, onProgress);
  } catch (failure) {
    if (failure instanceof Error && failure.message === tooLarge().message) throw failure;
    throw new Error("The download was interrupted. Try again.", { cause: failure });
  }
  const name = deriveFileName(url.href, response.headers.get("content-disposition"), contentType);
  return { blob, name };
}
