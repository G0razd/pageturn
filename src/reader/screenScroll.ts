const SCREEN_SHARE = 0.85;
const GLIDE_MS = 600;

export interface Glide {
  top: number;
  until: number;
}

export function screenTarget(
  scroller: Pick<HTMLElement, "scrollTop" | "scrollHeight" | "clientHeight">,
  direction: 1 | -1,
  glide: Glide | null,
  now: number,
): number {
  const from = glide && now < glide.until ? glide.top : scroller.scrollTop;
  const end = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
  return Math.min(end, Math.max(0, from + direction * scroller.clientHeight * SCREEN_SHARE));
}

export function scrollScreen(scroller: HTMLElement, direction: 1 | -1, glide: Glide | null): Glide {
  const now = performance.now();
  const top = screenTarget(scroller, direction, glide, now);
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  scroller.scrollTo({ top, behavior: still ? "auto" : "smooth" });
  return { top, until: now + GLIDE_MS };
}
