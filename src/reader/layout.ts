import type { Location } from "../book/types.ts";

export interface PageGeometry {
  pageWidth: number;
  pageHeight: number;
  spread: boolean;
  padX: number;
  padTop: number;
  padBottom: number;
  contentWidth: number;
  contentHeight: number;
  gap: number;
}

const MIN_SPREAD_WIDTH = 900;
const MIN_DOUBLE_WIDTH = 640;
const COMPACT_WIDTH = 600;
const SHORT_HEIGHT = 480;
const PHONE_MARGIN_Y = 32;
const PHONE_MARGIN_RATIO = 0.045;
const PHONE_MIN_MARGIN_X = 12;
const PHONE_MAX_MARGIN_X = 20;
const STAGE_INSET = 24;
const SHORT_STAGE_INSET = 6;
const PAGE_RATIO = 0.7;
const MAX_PAGE_HEIGHT = 1100;
const PDF_PX_PER_EM = 23;
export const PAGE_WIDTH_FILL = 1200;
export const COLUMN_WIDTH_FULL = 70;

export type SpreadMode = "auto" | "single" | "double";

export interface GeometryOptions {
  marginX?: number;
  marginY?: number;
  pageWidth?: number;
  spreadMode?: SpreadMode;
}

export const isPhoneStage = (width: number, height: number) =>
  width < COMPACT_WIDTH || height < SHORT_HEIGHT;

export function phoneMargins(options: GeometryOptions, width: number, height: number): GeometryOptions {
  if (!isPhoneStage(width, height)) return options;
  const side = Math.round(Math.min(PHONE_MAX_MARGIN_X, Math.max(PHONE_MIN_MARGIN_X, width * PHONE_MARGIN_RATIO)));
  return {
    ...options,
    marginX: Math.min(options.marginX ?? side, side),
    marginY: Math.min(options.marginY ?? PHONE_MARGIN_Y, PHONE_MARGIN_Y),
  };
}

export function stageInset(width: number, height: number): number {
  if (width < COMPACT_WIDTH) return 0;
  return height < SHORT_HEIGHT ? SHORT_STAGE_INSET : STAGE_INSET;
}

export function isSpread(
  availableWidth: number,
  availableHeight: number,
  mode: SpreadMode = "auto",
): boolean {
  if (availableWidth < COMPACT_WIDTH || mode === "single") return false;
  if (mode === "double" || availableHeight < SHORT_HEIGHT) return availableWidth >= MIN_DOUBLE_WIDTH;
  return availableWidth >= MIN_SPREAD_WIDTH && availableWidth > availableHeight * 1.15;
}

export function pageGeometry(
  availableWidth: number,
  availableHeight: number,
  options: GeometryOptions = {},
): PageGeometry {
  const compact = availableWidth < COMPACT_WIDTH;
  const spread = isSpread(availableWidth, availableHeight, options.spreadMode);
  const fillSetting = options.pageWidth !== undefined && options.pageWidth >= PAGE_WIDTH_FILL;
  const fill = fillSetting || availableHeight < SHORT_HEIGHT;
  const widthLimit = options.pageWidth !== undefined && !fillSetting ? options.pageWidth : Infinity;
  const slot = spread ? availableWidth / 2 : availableWidth;
  let pageHeight: number;
  let pageWidth: number;
  if (compact) {
    pageWidth = Math.min(availableWidth, widthLimit);
    pageHeight = availableHeight;
  } else if (fill) {
    pageHeight = availableHeight;
    pageWidth = Math.min(slot, widthLimit);
  } else {
    pageHeight = Math.min(availableHeight, MAX_PAGE_HEIGHT);
    pageWidth = Math.min(pageHeight * PAGE_RATIO, widthLimit, slot);
  }
  pageWidth = Math.floor(pageWidth);
  pageHeight = Math.floor(pageHeight);
  const padX = options.marginX ?? (compact ? 22 : Math.round(Math.max(32, pageWidth * 0.09)));
  const padTop = options.marginY ?? (compact ? 40 : 52);
  const padBottom = options.marginY ?? (compact ? 40 : 52);
  return {
    pageWidth,
    pageHeight,
    spread,
    padX,
    padTop,
    padBottom,
    contentWidth: pageWidth - padX * 2,
    contentHeight: pageHeight - padTop - padBottom,
    gap: padX * 2,
  };
}

export function scrollColumnWidth(em: number): string {
  return em >= COLUMN_WIDTH_FULL ? "none" : `${em}rem`;
}

export function pdfScrollWidth(availableWidth: number, em: number): number {
  return em >= COLUMN_WIDTH_FULL ? availableWidth : Math.min(availableWidth, em * PDF_PX_PER_EM);
}

export function columnCount(scrollWidth: number, columnWidth: number, gap: number): number {
  return Math.max(1, Math.round((scrollWidth + gap) / (columnWidth + gap)));
}

export function columnAt(offsetLeft: number, columnWidth: number, gap: number): number {
  return Math.max(0, Math.floor((offsetLeft + 2) / (columnWidth + gap)));
}

export interface PageRef {
  unit: number;
  page: number;
}

export class PageMap {
  readonly counts: number[];
  readonly leading: number;
  readonly starts: number[];
  readonly total: number;

  constructor(counts: number[], leading: number) {
    this.counts = counts;
    this.leading = leading;
    let next = leading;
    this.starts = counts.map((count) => {
      const start = next;
      next += count;
      return start;
    });
    this.total = next;
  }

  ref(index: number): PageRef | null {
    if (index < this.leading || index >= this.total) return null;
    let low = 0;
    let high = this.counts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.starts[middle]! <= index) low = middle;
      else high = middle - 1;
    }
    return { unit: low, page: index - this.starts[low]! };
  }

  index(unit: number, page: number): number {
    const count = this.counts[unit] ?? 1;
    return (this.starts[unit] ?? this.leading) + Math.min(Math.max(0, page), count - 1);
  }

  location(index: number): Location {
    const ref = this.ref(index);
    if (!ref) return { unit: 0, progress: 0 };
    return { unit: ref.unit, progress: ref.page / (this.counts[ref.unit] ?? 1) };
  }

  indexOf(location: Location): number {
    const count = this.counts[location.unit] ?? 1;
    return this.index(location.unit, Math.floor(location.progress * count + 1e-6));
  }
}

export function pdfPageSize(
  width: number,
  height: number,
  aspect: number,
  options: Pick<GeometryOptions, "pageWidth" | "spreadMode"> = {},
) {
  const spread = isSpread(width, height, options.spreadMode);
  const fill = options.pageWidth !== undefined && options.pageWidth >= PAGE_WIDTH_FILL;
  const limit = options.pageWidth !== undefined && !fill ? options.pageWidth : Infinity;
  let pageHeight = height;
  let pageWidth = pageHeight * aspect;
  const maxWidth = Math.min(spread ? width / 2 : width, limit);
  if (pageWidth > maxWidth) {
    pageWidth = maxWidth;
    pageHeight = pageWidth / aspect;
  }
  return { pageWidth: Math.floor(pageWidth), pageHeight: Math.floor(pageHeight), spread };
}

const URL_BAR_JITTER = 120;

export function relayoutNeeded(laidOut: { width: number; height: number }, next: { width: number; height: number }) {
  return laidOut.width !== next.width || Math.abs(laidOut.height - next.height) > URL_BAR_JITTER;
}

export function fitScale(laidOut: { width: number; height: number }, next: { width: number; height: number }) {
  return Math.min(1, next.width / laidOut.width, next.height / laidOut.height);
}

export function trackLocation(map: PageMap, anchor: Location, index: number): Location {
  return map.indexOf(anchor) === index ? anchor : map.location(index);
}
