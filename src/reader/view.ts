import type { Location, NavRequest } from "../book/types.ts";

export interface ViewHandle {
  navigate(request: NavRequest): void;
  next(): void;
  prev(): void;
  seek(fraction: number): void;
}

export interface ViewPosition {
  location: Location;
  page?: number;
  pages?: number;
  fraction: number;
  label?: string;
}

export interface Highlight {
  unit: number;
  start: number;
  end: number;
}

export function internalLink(event: Event): { unit: number; anchor?: string } | null {
  const element = event.target instanceof Element ? event.target.closest("a[data-unit]") : null;
  if (!element) return null;
  event.preventDefault();
  return {
    unit: Number(element.getAttribute("data-unit")),
    anchor: element.getAttribute("data-anchor") ?? undefined,
  };
}
