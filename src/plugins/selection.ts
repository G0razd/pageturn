export const SELECTION_MAX_CHARS = 4000;

export interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

interface Size {
  width: number;
  height: number;
}

export const relativeTo = (rect: AnchorRect, box: { top: number; left: number }): AnchorRect => ({
  top: rect.top - box.top,
  bottom: rect.bottom - box.top,
  left: rect.left - box.left,
  right: rect.right - box.left,
});

export function normalizeSelection(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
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
