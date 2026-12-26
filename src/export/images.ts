import { parseBody } from "./dom.ts";

export interface FetchedImage {
  bytes: Uint8Array;
  type: string;
}

const XLINK_NS = "http://www.w3.org/1999/xlink";

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/avif": "avif",
};

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

export function sniffImageType(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes.subarray(8), [0x57, 0x45, 0x42, 0x50])
  ) {
    return "image/webp";
  }
  return null;
}

export function imageExtension(type: string): string | null {
  return EXTENSIONS[type] ?? null;
}

export async function fetchBlobImage(url: string, signal?: AbortSignal): Promise<FetchedImage | null> {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const declared = (response.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
    const type = imageExtension(declared) ? declared : sniffImageType(bytes);
    return type ? { bytes, type } : null;
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

export async function fetchImages(urls: string[], signal?: AbortSignal): Promise<Map<string, FetchedImage>> {
  const unique = Array.from(new Set(urls));
  const fetched = await Promise.all(unique.map((url) => fetchBlobImage(url, signal)));
  const images = new Map<string, FetchedImage>();
  unique.forEach((url, index) => {
    const image = fetched[index];
    if (image) images.set(url, image);
  });
  return images;
}

export const XLINK_HREF = "xlink:href";
export const SVG_PICTURES = "image, feImage";

const svgAddress = (picture: Element) =>
  picture.getAttribute("href") ?? picture.getAttribute(XLINK_HREF) ?? "";

export function blobImageUrls(html: string): string[] {
  const body = parseBody(html);
  return [
    ...Array.from(body.querySelectorAll("img"), (image) => image.getAttribute("src") ?? ""),
    ...Array.from(body.querySelectorAll(SVG_PICTURES), svgAddress),
  ].filter((src) => src.startsWith("blob:"));
}

export function rewriteImageSources(html: string, resolve: (src: string) => string | null): string {
  const body = parseBody(html);
  for (const image of Array.from(body.querySelectorAll("img"))) {
    const resolved = resolve(image.getAttribute("src") ?? "");
    if (resolved === null) image.remove();
    else image.setAttribute("src", resolved);
  }
  for (const picture of Array.from(body.querySelectorAll(SVG_PICTURES))) {
    const address = svgAddress(picture);
    if (!address) continue;
    const resolved = resolve(address);
    if (resolved === null) {
      picture.remove();
      continue;
    }
    picture.removeAttribute("href");
    picture.setAttributeNS(XLINK_NS, XLINK_HREF, resolved);
  }
  return body.innerHTML;
}

export const hasSvg = (html: string) => parseBody(html).querySelector("svg") !== null;

export function withoutSvgPages(html: string): string {
  const body = parseBody(html);
  for (const svg of Array.from(body.querySelectorAll("svg"))) svg.remove();
  return body.innerHTML;
}

export function bytesToDataUrl({ bytes, type }: FetchedImage): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return `data:${type};base64,${btoa(binary)}`;
}
