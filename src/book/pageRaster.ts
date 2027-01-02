export interface PixelSize {
  width: number;
  height: number;
}

export interface Strip {
  top: number;
  rows: number;
  sourceTop: number;
  sourceRows: number;
}

const MAX_CANVAS_PIXELS = 16_000_000;
const WHOLE_SCAN_PIXELS = 4_000_000;
const KEPT_PIXELS = 24_000_000;
const STRIP_PIXELS = 1_000_000;

const pixelsOf = ({ width, height }: PixelSize) => width * height;

export function sizeWithin(size: PixelSize, maxPixels: number): PixelSize {
  if (pixelsOf(size) <= maxPixels) return size;
  const scale = Math.sqrt(maxPixels / pixelsOf(size));
  return {
    width: Math.max(1, Math.floor(size.width * scale)),
    height: Math.max(1, Math.floor(size.height * scale)),
  };
}

export function drawnSize(scan: PixelSize, width: number): PixelSize {
  const rounded = Math.round(width);
  return sizeWithin(
    { width: rounded, height: Math.round((rounded * scan.height) / scan.width) },
    MAX_CANVAS_PIXELS,
  );
}

export function keptSize(scan: PixelSize, drawn: PixelSize): PixelSize {
  const pixels = Math.max(WHOLE_SCAN_PIXELS, pixelsOf(drawn));
  return sizeWithin(scan, Math.min(pixels, MAX_CANVAS_PIXELS));
}

export function isSharpEnough(kept: PixelSize, scan: PixelSize, drawn: PixelSize): boolean {
  return kept.width >= keptSize(scan, drawn).width;
}

export function pagesToDrop(kept: Iterable<[number, PixelSize]>, maxPixels = KEPT_PIXELS): number[] {
  const dropped: number[] = [];
  let pixels = 0;
  for (const [index, size] of [...kept].reverse()) {
    pixels += pixelsOf(size);
    if (pixels > maxPixels && pixels > pixelsOf(size)) dropped.push(index);
  }
  return dropped;
}

export function stripsOf(scan: PixelSize, target: PixelSize): Strip[] {
  const scale = scan.height / target.height;
  const overlap = Math.ceil(scale) * 2;
  const rows = Math.max(1, Math.floor(STRIP_PIXELS / scan.width / scale));
  const strips: Strip[] = [];
  for (let top = 0; top < target.height; top += rows) {
    const count = Math.min(rows, target.height - top);
    const sourceTop = Math.max(0, Math.floor(top * scale) - overlap);
    const sourceEnd = Math.min(scan.height, Math.ceil((top + count) * scale) + overlap);
    strips.push({ top, rows: count, sourceTop, sourceRows: sourceEnd - sourceTop });
  }
  return strips;
}

export function shrinkToCanvas(image: ImageData, target: PixelSize): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;
  const context = canvas.getContext("2d")!;
  const buffer = document.createElement("canvas");
  const strips = stripsOf(image, target);
  buffer.width = image.width;
  buffer.height = Math.max(...strips.map(({ sourceRows }) => sourceRows));
  const bufferContext = buffer.getContext("2d")!;
  const scale = target.height / image.height;
  context.imageSmoothingQuality = "high";
  for (const { top, rows, sourceTop, sourceRows } of strips) {
    bufferContext.putImageData(image, 0, -sourceTop, 0, sourceTop, image.width, sourceRows);
    context.save();
    context.beginPath();
    context.rect(0, top, target.width, rows);
    context.clip();
    context.drawImage(
      buffer,
      0,
      0,
      image.width,
      sourceRows,
      0,
      sourceTop * scale,
      target.width,
      sourceRows * scale,
    );
    context.restore();
  }
  releaseCanvas(buffer);
  return canvas;
}

export function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}
