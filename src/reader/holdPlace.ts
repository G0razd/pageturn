export const HOLD_MS = 2000;
const SCROLL_ROUNDING = 2;
const READER_INPUT = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

const DRAWN = { "content-visibility": "visible", contain: "layout paint style" };

export const topInSection = (section: HTMLElement, progress: number) =>
  section.offsetTop + section.offsetHeight * progress;

export const progressInSection = (section: HTMLElement, top: number) =>
  Math.min(1, Math.max(0, (top - section.offsetTop) / Math.max(1, section.offsetHeight)));

export function holdPlace(
  scroller: HTMLElement,
  section: HTMLElement,
  top: () => number,
  onExpire: () => void = () => {},
): () => void {
  let held = 0;
  const align = () => {
    scroller.scrollTop = Math.max(0, top());
    held = scroller.scrollTop;
  };
  const onScroll = () => {
    if (Math.abs(scroller.scrollTop - held) > SCROLL_ROUNDING) expire();
  };
  const observer = new ResizeObserver(align);
  const release = () => {
    clearTimeout(timer);
    observer.disconnect();
    scroller.removeEventListener("scroll", onScroll);
    for (const type of READER_INPUT) window.removeEventListener(type, expire, true);
    const height = section.offsetHeight;
    for (const name of Object.keys(DRAWN)) section.style.removeProperty(name);
    section.style.setProperty("contain-intrinsic-size", `auto ${height}px`);
    scroller.style.removeProperty("overflow-anchor");
  };
  const expire = () => {
    release();
    onExpire();
  };
  const timer = setTimeout(expire, HOLD_MS);
  for (const [name, value] of Object.entries(DRAWN)) section.style.setProperty(name, value);
  scroller.style.setProperty("overflow-anchor", "none");
  align();
  for (const sibling of section.parentElement?.children ?? []) observer.observe(sibling);
  for (const type of READER_INPUT) window.addEventListener(type, expire, { capture: true, passive: true });
  scroller.addEventListener("scroll", onScroll, { passive: true });
  return release;
}
