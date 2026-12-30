const PART_BYTES = 1 << 20;

function markedParts(size: number): [number, number][] {
  if (size <= 3 * PART_BYTES) return [[0, size]];
  const middle = Math.floor((size - PART_BYTES) / 2);
  return [0, middle, size - PART_BYTES].map((from) => [from, from + PART_BYTES]);
}

function bytesOf(base64url: string) {
  const text = atob(base64url.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(text, (letter) => letter.charCodeAt(0));
}

const base64urlOf = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

export async function markOf(file: Blob, markKey: string): Promise<string> {
  const parts = markedParts(file.size).map(([from, to]) => file.slice(from, to));
  const marked = await new Blob([`${file.size}:`, ...parts]).arrayBuffer();
  const algorithm = { name: "HMAC", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("raw", bytesOf(markKey), algorithm, false, ["sign"]);
  return base64urlOf(new Uint8Array(await crypto.subtle.sign("HMAC", key, marked)));
}
