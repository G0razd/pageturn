const DEFINE_MAX_WORDS = 3;
const EXPLAIN_MAX_WORDS = 8;
const DEFINE_MAX_CHARS = 48;
const EXPLAIN_MAX_CHARS = 120;
export const SELECTION_MAX_CHARS = 4000;

export interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface Size {
  width: number;
  height: number;
}

export function normalizeSelection(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function lookupAvailability(text: string): { define: boolean; explain: boolean } {
  const words = wordCount(text);
  return {
    define: words >= 1 && words <= DEFINE_MAX_WORDS && text.length <= DEFINE_MAX_CHARS,
    explain: words >= 1 && words <= EXPLAIN_MAX_WORDS && text.length <= EXPLAIN_MAX_CHARS,
  };
}

export function lookupTerm(text: string): string {
  return text.replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, "");
}

export function placeFloating(
  anchor: AnchorRect,
  size: Size,
  viewport: Size,
  prefer: "above" | "below",
  gap = 10,
  margin = 8,
): { left: number; top: number } {
  const above = anchor.top - size.height - gap;
  const below = anchor.bottom + size.height + gap <= viewport.height - margin ? anchor.bottom + gap : null;
  const fitsAbove = above >= margin;
  let top: number;
  if (prefer === "above") top = fitsAbove ? above : (below ?? margin);
  else top = below ?? (fitsAbove ? above : margin);
  const center = (anchor.left + anchor.right) / 2 - size.width / 2;
  const left = Math.max(margin, Math.min(center, viewport.width - size.width - margin));
  return { left, top };
}
