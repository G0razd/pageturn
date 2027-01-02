import type { ArrivingFile } from "../book/arrivingFile.ts";
import { t } from "../i18n/translate.ts";
import { MAX_REMOTE_BYTES, parseHttpUrl } from "./allowedUrl.ts";
import { byteRelay, partReader, sizeInParts } from "./arrivingFile.ts";
import { deriveFileName } from "./fileName.ts";

export interface FetchedBook {
  blob: Blob;
  name: string;
}

interface Download {
  name: string;
  whole: Promise<Blob>;
  arrivingPdf: ArrivingFile | null;
}

export type DownloadProxy = (url: string) => string;

const tooLarge = () => new Error(t("error.tooLarge"));

function httpErrorMessage(status: number) {
  if (status === 404 || status === 410) return t("error.notFound");
  if (status === 413) return tooLarge().message;
  if (status === 400 || status === 403 || status === 401) return t("error.refused", { status });
  return t("error.downloadFailed", { status });
}

async function readBody(
  response: Response,
  onProgress: (loaded: number, total: number | null) => void,
  onBytes?: (bytes: Uint8Array) => void,
) {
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
    onBytes?.(value);
    onProgress(loaded, total);
  }
  return new Blob(chunks);
}

async function request(url: string, proxy?: DownloadProxy, signal?: AbortSignal) {
  try {
    return { response: await fetch(url, { signal }), isDirect: true };
  } catch (failure) {
    if (!proxy) throw failure;
    return { response: await fetch(proxy(url), { signal }), isDirect: false };
  }
}

export async function startDownload(
  rawUrl: string,
  onProgress: (loaded: number, total: number | null) => void,
  proxy?: DownloadProxy,
  signal?: AbortSignal,
): Promise<Download> {
  const url = parseHttpUrl(rawUrl);
  if (!url) throw new Error(t("error.invalidLink"));
  let response: Response;
  let isDirect: boolean;
  try {
    ({ response, isDirect } = await request(url.href, proxy, signal));
  } catch (failure) {
    throw new Error(t("error.unreachable"), { cause: failure });
  }
  if (!response.ok) throw new Error(httpErrorMessage(response.status));
  const contentType = response.headers.get("content-type");
  if (/^text\/html/i.test(contentType ?? "")) throw new Error(t("error.webPage"));
  const name = deriveFileName(url.href, response.headers.get("content-disposition"), contentType);
  const isPdf = /\.pdf$/i.test(name) || /^application\/pdf/i.test(contentType ?? "");
  const size = isDirect && isPdf ? sizeInParts(response) : null;
  const relay = byteRelay();
  const whole = readBody(response, onProgress, size === null ? undefined : relay.add).catch(
    (failure: unknown) => {
      if (failure instanceof Error && failure.message === tooLarge().message) throw failure;
      throw new Error(t("error.interrupted"), { cause: failure });
    },
  );
  whole.catch(() => undefined);
  if (size === null) return { name, whole, arrivingPdf: null };
  const readPart = partReader(response.url || url.href, size, response.headers.get("etag"));
  return { name, whole, arrivingPdf: { size, whole, onBytes: relay.onBytes, readPart } };
}

export async function fetchBook(...request: Parameters<typeof startDownload>): Promise<FetchedBook> {
  const { name, whole } = await startDownload(...request);
  return { blob: await whole, name };
}
