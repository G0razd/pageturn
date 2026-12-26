import type { Location } from "../book/types.ts";
import { heldPage } from "./spreads.ts";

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
const SHORT_WIDTH = 960;
const RUNNING_HEAD_ROOM = 28;
const STAGE_INSET = 24;
const SHORT_STAGE_INSET = 6;
const PAGE_RATIO = 0.7;
const MIN_PAGE_WIDTH = 420;
const MIN_SPREAD_CHARS = 28;
const CHAR_WIDTH_EM = 0.5;
const MIN_TEXT_SHARE = 0.75;
const MAX_MARGIN_Y_SHARE = 0.2;
const ROOT_FONT_PX = 16;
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
  fontSize?: number;
}

export interface Stage {
  width: number;
  height: number;
  viewportHeight: number;
}

export const charsPerLine = (contentWidth: number, fontSize: number) =>
  Math.round(contentWidth / (fontSize * CHAR_WIDTH_EM));

const isSideways = (width: number, height: number) => height < SHORT_HEIGHT && width <= SHORT_WIDTH;

export function phonePosture(width: number, height: number): "upright" | "sideways" | null {
  if (width < COMPACT_WIDTH) return "upright";
  return isSideways(width, height) ? "sideways" : null;
}

export const isPhoneStage = (width: number, height: number) => phonePosture(width, height) !== null;

export interface MarginLimits {
  marginX: number;
  marginY: number;
}

const evenDown = (value: number) => Math.max(0, Math.floor(value / 2) * 2);

export function marginLimits(width: number, height: number, fontSize: number): MarginLimits {
  const readable = Math.min(MIN_SPREAD_CHARS * CHAR_WIDTH_EM * fontSize, width * MIN_TEXT_SHARE);
  return {
    marginX: evenDown((width - readable) / 2),
    marginY: evenDown(height * MAX_MARGIN_Y_SHARE),
  };
}

export const hasRunningHeads = (geometry: Pick<PageGeometry, "padTop">) =>
  geometry.padTop >= RUNNING_HEAD_ROOM;

export function stageInset(width: number, height: number): number {
  if (width < COMPACT_WIDTH) return 0;
  if (isSideways(width, height)) return SHORT_STAGE_INSET;
  let inset = STAGE_INSET;
  while (inset > 0 && isPhoneStage(width - inset * 2, height - inset * 2)) inset--;
  return inset;
}

export function isSpread(
  availableWidth: number,
  availableHeight: number,
  mode: SpreadMode = "auto",
): boolean {
  if (availableWidth < COMPACT_WIDTH || mode === "single") return false;
  if (mode === "double" || isSideways(availableWidth, availableHeight))
    return availableWidth >= MIN_DOUBLE_WIDTH;
  return availableWidth >= MIN_SPREAD_WIDTH && availableWidth > availableHeight * 1.15;
}

export function pageGeometry(
  availableWidth: number,
  availableHeight: number,
  options: GeometryOptions = {},
): PageGeometry {
  const geometry = sizePage(
    availableWidth,
    availableHeight,
    options,
    isSpread(availableWidth, availableHeight, options.spreadMode),
  );
  const cramped =
    options.fontSize !== undefined &&
    charsPerLine(geometry.contentWidth, options.fontSize) < MIN_SPREAD_CHARS;
  return geometry.spread && cramped ? sizePage(availableWidth, availableHeight, options, false) : geometry;
}

function sizePage(
  availableWidth: number,
  availableHeight: number,
  options: GeometryOptions,
  spread: boolean,
): PageGeometry {
  const compact = availableWidth < COMPACT_WIDTH;
  const fill = options.pageWidth !== undefined && options.pageWidth >= PAGE_WIDTH_FILL;
  const widthLimit = options.pageWidth !== undefined && !fill ? options.pageWidth : Infinity;
  const slot = Math.min(spread ? availableWidth / 2 : availableWidth, widthLimit);
  const wholeStage = compact || fill || isSideways(availableWidth, availableHeight);
  const height = wholeStage ? availableHeight : Math.min(availableHeight, MAX_PAGE_HEIGHT);
  const pageHeight = Math.floor(height);
  const pageWidth = Math.floor(
    wholeStage ? slot : Math.min(Math.max(height * PAGE_RATIO, MIN_PAGE_WIDTH), slot),
  );
  const limits = marginLimits(pageWidth, pageHeight, options.fontSize ?? ROOT_FONT_PX);
  const wantedX = options.marginX ?? (compact ? 22 : Math.round(Math.max(32, pageWidth * 0.09)));
  const wantedY = options.marginY ?? (compact ? 40 : 52);
  const padX = Math.min(wantedX, limits.marginX);
  const padY = Math.min(wantedY, limits.marginY);
  return {
    pageWidth,
    pageHeight,
    spread,
    padX,
    padTop: padY,
    padBottom: padY,
    contentWidth: pageWidth - padX * 2,
    contentHeight: pageHeight - padY * 2,
    gap: padX * 2,
  };
}

export function stagePage(width: number, height: number, options: GeometryOptions): PageGeometry {
  const inset = stageInset(width, height) * 2;
  return pageGeometry(width - inset, height - inset, options);
}

export function scrollLimits(
  width: number,
  height: number,
  { columnWidth, fontSize }: { columnWidth: number; fontSize: number },
): MarginLimits {
  const column = columnWidth >= COLUMN_WIDTH_FULL ? width : Math.min(width, columnWidth * ROOT_FONT_PX);
  return marginLimits(column, height, fontSize);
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

export function continuationOffset(
  usedHeight: number,
  marginAfter: number,
  marginBefore: number,
  pageHeight: number,
): number {
  return Math.min(pageHeight, usedHeight + Math.max(marginAfter, marginBefore) - marginBefore);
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

  constructor(counts: number[], leading: number, continued: readonly boolean[] = []) {
    this.counts = counts;
    this.leading = leading;
    let next = leading;
    this.starts = counts.map((count, unit) => {
      const start = continued[unit] && unit > 0 ? next - 1 : next;
      next = Math.max(next, start + count);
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
    while (this.counts[low] === 0) low--;
    return { unit: low, page: index - this.starts[low]! };
  }

  refs(index: number): PageRef[] {
    const last = this.ref(index);
    if (!last) return [];
    const refs = [last];
    for (let unit = last.unit - 1; unit >= 0; unit--) {
      if (this.counts[unit] === 0) continue;
      const page = index - this.starts[unit]!;
      if (page >= this.counts[unit]!) break;
      refs.unshift({ unit, page });
    }
    return refs;
  }

  index(unit: number, page: number): number {
    const count = this.counts[unit] ?? 1;
    const start = this.starts[unit] ?? this.leading;
    return Math.min(start + Math.min(Math.max(0, page), Math.max(0, count - 1)), this.total - 1);
  }

  location(index: number): Location {
    const ref = this.ref(index);
    if (!ref) return { unit: 0, progress: 0 };
    return { unit: ref.unit, progress: ref.page / (this.counts[ref.unit] ?? 1) };
  }

  locationIn(unit: number, index: number): Location {
    const count = this.counts[unit];
    if (!count) return this.location(index);
    return { unit, progress: (index - this.starts[unit]!) / count };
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

export function relayoutNeeded(laidOut: Stage, next: Stage, touch: boolean): boolean {
  if (laidOut.width !== next.width) return true;
  if (laidOut.height === next.height) return false;
  const barsChanged =
    Math.abs(laidOut.viewportHeight - laidOut.height - (next.viewportHeight - next.height)) > 1;
  return !touch || barsChanged || Math.abs(laidOut.height - next.height) > URL_BAR_JITTER;
}

export function fitScale(
  laidOut: Pick<Stage, "width" | "height">,
  next: Pick<Stage, "width" | "height">,
): number {
  return Math.min(1, next.width / laidOut.width, next.height / laidOut.height);
}

export function trackLocation(map: PageMap, anchor: Location, index: number, spread: boolean): Location {
  const page = map.indexOf(anchor);
  return heldPage(page, index, spread) === page ? anchor : map.location(index);
}
