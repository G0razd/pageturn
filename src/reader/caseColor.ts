import type { ReflowBook } from "../book/types.ts";
import { luminance, mapLight, type Rgba } from "./contrast.ts";

const MAX_LUMINANCE = 0.3;
const MIN_LUMINANCE = 0.03;
const MIN_ALPHA = 128;
const SAMPLE_SIZE = 32;

export function averageColor(pixels: ArrayLike<number>): Rgba | null {
  const sum = [0, 0, 0];
  let count = 0;
  for (let at = 0; at + 3 < pixels.length; at += 4) {
    if (pixels[at + 3]! < MIN_ALPHA) continue;
    for (const channel of [0, 1, 2]) sum[channel]! += pixels[at + channel]!;
    count++;
  }
  return count ? [sum[0]! / count, sum[1]! / count, sum[2]! / count, 1] : null;
}

export function fitCaseColor(color: Rgba): Rgba {
  const light = luminance(color);
  if (light > MAX_LUMINANCE) return mapLight(color, (value) => (value * MAX_LUMINANCE) / light);
  if (light < MIN_LUMINANCE) {
    const lift = (MIN_LUMINANCE - light) / (1 - light);
    return mapLight(color, (value) => value + lift * (1 - value));
  }
  return mapLight(color, (value) => value);
}

async function sampleCover(url: string): Promise<string | undefined> {
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SAMPLE_SIZE;
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    const average = averageColor(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data);
    return average ? `rgb(${fitCaseColor(average).slice(0, 3).join(", ")})` : undefined;
  } catch {
    return undefined;
  }
}

const sampled = new WeakMap<ReflowBook, Promise<string | undefined>>();

export function bookCaseColor(book: ReflowBook): Promise<string | undefined> {
  if (!book.coverUrl) return Promise.resolve(undefined);
  const known = sampled.get(book);
  if (known) return known;
  const color = sampleCover(book.coverUrl);
  sampled.set(book, color);
  return color;
}
