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
const PAGE_RATIO = 0.7;

export function pageGeometry(availableWidth: number, availableHeight: number): PageGeometry {
  const compact = availableWidth < 600;
  const spread = availableWidth >= MIN_SPREAD_WIDTH && availableWidth > availableHeight * 1.15;
  let pageHeight: number;
  let pageWidth: number;
  if (compact) {
    pageWidth = availableWidth;
    pageHeight = availableHeight;
  } else if (spread) {
    pageHeight = Math.min(availableHeight, 1100);
    pageWidth = Math.min(pageHeight * PAGE_RATIO, availableWidth / 2);
  } else {
    pageHeight = Math.min(availableHeight, 1100);
    pageWidth = Math.min(pageHeight * PAGE_RATIO, availableWidth);
  }
  pageWidth = Math.floor(pageWidth);
  pageHeight = Math.floor(pageHeight);
  const padX = compact ? 22 : Math.round(Math.max(32, pageWidth * 0.09));
  const padTop = compact ? 40 : 52;
  const padBottom = compact ? 40 : 52;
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

export function pdfPageSize(width: number, height: number, aspect: number) {
  const spread = width >= 900 && width > height * 1.15;
  let pageHeight = height;
  let pageWidth = pageHeight * aspect;
  const maxWidth = spread ? width / 2 : width;
  if (pageWidth > maxWidth) {
    pageWidth = maxWidth;
    pageHeight = pageWidth / aspect;
  }
  return { pageWidth: Math.floor(pageWidth), pageHeight: Math.floor(pageHeight), spread };
}
