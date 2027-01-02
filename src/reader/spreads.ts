export interface Spread {
  left: number | null;
  right: number | null;
}

export type Placement = "left" | "right";

export interface FlipRoles {
  direction: 1 | -1;
  stay: number | null;
  under: number | null;
  front: number | null;
  back: number | null;
}

export function spreadCount(count: number, spread: boolean): number {
  if (count <= 0) return 0;
  return spread ? Math.floor(count / 2) + 1 : count;
}

export function spreadOfPage(index: number, spread: boolean): number {
  return spread ? Math.floor((index + 1) / 2) : index;
}

export function heldPage(held: number, shown: number, spread: boolean): number {
  return spreadOfPage(held, spread) === spreadOfPage(shown, spread) ? held : shown;
}

export function pagesOf(spreadIndex: number, count: number, spread: boolean): Spread {
  if (!spread) return { left: null, right: spreadIndex };
  if (spreadIndex === 0) return { left: null, right: 0 };
  const right = spreadIndex * 2;
  return { left: right - 1, right: right < count ? right : null };
}

export function anchorPage(spreadIndex: number, count: number, spread: boolean): number {
  const pages = pagesOf(spreadIndex, count, spread);
  return pages.left ?? pages.right ?? 0;
}

export function placementOf(index: number, spread: boolean): Placement {
  return spread && index % 2 === 1 ? "left" : "right";
}

export function flipRoles(from: number, to: number, count: number, spread: boolean): FlipRoles {
  const start = pagesOf(from, count, spread);
  const end = pagesOf(to, count, spread);
  if (!spread) {
    return to > from
      ? { direction: 1, stay: null, under: end.right, front: start.right, back: null }
      : { direction: -1, stay: start.right, under: null, front: null, back: end.right };
  }
  return to > from
    ? { direction: 1, stay: start.left, under: end.right, front: start.right, back: end.left }
    : { direction: -1, stay: start.right, under: end.left, front: start.left, back: end.right };
}

export function stackDepth(pages: number): number {
  if (pages <= 0) return 0;
  return Math.round(Math.min(16, 1.5 + pages * 0.04) * 10) / 10;
}

export function dragProgress(deltaX: number, direction: 1 | -1, travel: number): number {
  if (travel <= 0) return 0;
  return Math.max(0, Math.min(1, (-deltaX * direction) / travel));
}

export const dragDirection = (pointerType: string, deltaX: number, pressed: 1 | -1): 1 | -1 =>
  pointerType === "mouse" ? pressed : deltaX < 0 ? 1 : -1;

export interface TapContext {
  spread: boolean;
  focus: boolean;
  touch: boolean;
}

export function tapDirection(x: number, { spread, focus, touch }: TapContext): 1 | -1 | null {
  const middleShowsBars = !spread || (focus && touch);
  if (middleShowsBars && x > 1 / 3 && x < 2 / 3) return null;
  return x >= 0.5 ? 1 : -1;
}

export function shouldCompleteDrag(progress: number, velocity: number, direction: 1 | -1): boolean {
  return progress > 0.35 || (progress > 0.05 && -velocity * direction > 0.4);
}

export const isSideways = (dx: number, dy: number): boolean =>
  Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2;

export interface FingerMove {
  dx: number;
  dy: number;
  ms: number;
  width: number;
}

export function swipeDirection({ dx, dy, ms, width }: FingerMove): 1 | -1 | null {
  if (!isSideways(dx, dy)) return null;
  const direction = dx < 0 ? 1 : -1;
  return shouldCompleteDrag(Math.abs(dx) / width, dx / Math.max(1, ms), direction) ? direction : null;
}

export function prefetchOrder(anchor: number, behind: number, ahead: number, count: number): number[] {
  const order: number[] = [];
  for (let step = 1; step <= Math.max(behind, ahead); step++) {
    if (step <= ahead && anchor + step < count) order.push(anchor + step);
    if (step <= behind && anchor - step >= 0) order.push(anchor - step);
  }
  return order;
}
