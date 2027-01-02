import type { ArrivingFile } from "../book/arrivingFile.ts";

const SMALLEST_IN_PARTS = 2 * 65536;

export function sizeInParts(response: Response): number | null {
  const { headers } = response;
  const size = Number(headers.get("content-length"));
  const isPlain = /^(?:identity)?$/i.test(headers.get("content-encoding") ?? "");
  const allowed = response.status === 200 && isPlain && headers.get("accept-ranges") === "bytes";
  return allowed && size > SMALLEST_IN_PARTS ? size : null;
}

export function byteRelay() {
  const arrived: Uint8Array[] = [];
  let listener: ((bytes: Uint8Array) => void) | undefined;
  return {
    add(bytes: Uint8Array) {
      if (listener) listener(bytes);
      else arrived.push(bytes);
    },
    onBytes(next: (bytes: Uint8Array) => void) {
      arrived.splice(0).forEach(next);
      listener = next;
    },
  };
}

export function partReader(url: string, size: number, version: string | null): ArrivingFile["readPart"] {
  let refused = false;
  return async (begin, end, signal) => {
    if (refused) return null;
    const range = `${begin}-${end - 1}`;
    try {
      const response = await fetch(url, { headers: { Range: `bytes=${range}` }, cache: "no-store", signal });
      const sent = response.headers.get("content-range");
      const isAnotherPart = sent !== null && sent !== `bytes ${range}/${size}`;
      if (response.status !== 206 || isAnotherPart || response.headers.get("etag") !== version) {
        refused = true;
        void response.body?.cancel();
        return null;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      return bytes.length === end - begin ? bytes : null;
    } catch {
      return null;
    }
  };
}
