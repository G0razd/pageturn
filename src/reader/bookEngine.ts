import type { FlipWindow, PageTurn } from "../perf/policy.ts";
import {
  anchorPage,
  dragProgress,
  flipRoles,
  pagesOf,
  placementOf,
  prefetchOrder,
  shouldCompleteDrag,
  spreadCount,
  spreadOfPage,
  stackDepth,
  type FlipRoles,
} from "./spreads.ts";

export interface PageSource {
  count: number;
  width: number;
  height: number;
  spread: boolean;
  startPage: number;
  fill(index: number, element: HTMLElement): void | Promise<void>;
  clear?(index: number, element: HTMLElement): void;
  isHard?(index: number): boolean;
  pageClass?(index: number): string;
}

export interface BookEngineOptions {
  source: PageSource;
  turnStyle(): PageTurn;
  window(): FlipWindow;
  light(): boolean;
  onFlip(index: number): void;
  onPageClick(event: MouseEvent): void;
}

interface MountedPage {
  wrap: HTMLDivElement;
  page: HTMLDivElement;
  shade: HTMLDivElement;
}

interface ActiveFlip {
  from: number;
  to: number;
  roles: FlipRoles;
  animations: Animation[];
  duration: number;
}

interface Press {
  pointerId: number;
  x0: number;
  y0: number;
  t0: number;
  direction: 1 | -1;
  grab: boolean;
  moved: boolean;
  dragging: boolean;
  progress: number;
}

const FLIP_MS = 760;
const FAST_FLIP_MS = 380;
const SLIDE_MS = 260;
const FLIP_EASE = "cubic-bezier(0.45, 0.05, 0.25, 1)";
const SLIDE_EASE = "cubic-bezier(0.4, 0, 0.2, 1)";
const SLIDE_SHIFT = 48;
const MOUSE_GRAB_ZONE = 0.18;
const PREFETCH_DELAY_MS = 160;
const PREFETCH_STEP_MS = 50;

export class BookEngine {
  private readonly host: HTMLElement;
  private readonly area: HTMLElement;
  private readonly options: BookEngineOptions;
  private readonly source: PageSource;
  private readonly tilt: HTMLDivElement;
  private readonly board: HTMLDivElement;
  private readonly pages: HTMLDivElement;
  private readonly mounted = new Map<number, MountedPage>();
  private readonly total: number;
  private spread: number;
  private active: ActiveFlip | null = null;
  private press: Press | null = null;
  private suppressClick = false;
  private tiltFrame = 0;
  private prefetchTimer = 0;
  private tiltTarget = { x: 0, y: 0 };

  constructor(host: HTMLElement, options: BookEngineOptions) {
    this.host = host;
    this.area = host.parentElement ?? host;
    this.options = options;
    this.source = options.source;
    this.total = spreadCount(this.source.count, this.source.spread);
    this.spread = Math.min(spreadOfPage(this.source.startPage, this.source.spread), this.total - 1);

    const floor = div("book3d-floor");
    const enter = div("book3d-enter");
    this.tilt = div("book3d-tilt");
    this.board = div("book3d-board");
    this.pages = div("book3d-pages");
    this.tilt.append(
      this.board,
      div("book3d-edge book3d-edge-left"),
      div("book3d-edge book3d-edge-right"),
      this.pages,
    );
    enter.append(this.tilt);
    host.replaceChildren(floor, enter);
    host.style.setProperty("--page-w", `${this.source.width}px`);

    this.pages.addEventListener("pointerdown", this.onPointerDown);
    this.pages.addEventListener("pointermove", this.onPointerMove);
    this.pages.addEventListener("pointerup", this.onPointerUp);
    this.pages.addEventListener("pointercancel", this.onPointerCancel);
    this.pages.addEventListener("click", this.onClick);
    this.area.addEventListener("pointermove", this.onTilt);
    this.area.addEventListener("pointerleave", this.onTiltLeave);

    this.settle(this.spread);
    options.onFlip(this.current());
  }

  current(): number {
    const spread = this.active ? this.active.to : this.spread;
    return anchorPage(spread, this.source.count, this.source.spread);
  }

  pageElement(index: number): HTMLElement | undefined {
    return this.mounted.get(index)?.page;
  }

  next() {
    this.go((this.active?.to ?? this.spread) + 1);
  }

  prev() {
    this.go((this.active?.to ?? this.spread) - 1);
  }

  turnTo(index: number) {
    const target = Math.max(0, Math.min(index, this.source.count - 1));
    this.go(spreadOfPage(target, this.source.spread));
  }

  destroy() {
    this.finishActive();
    cancelAnimationFrame(this.tiltFrame);
    clearTimeout(this.prefetchTimer);
    this.pages.removeEventListener("pointerdown", this.onPointerDown);
    this.pages.removeEventListener("pointermove", this.onPointerMove);
    this.pages.removeEventListener("pointerup", this.onPointerUp);
    this.pages.removeEventListener("pointercancel", this.onPointerCancel);
    this.pages.removeEventListener("click", this.onClick);
    this.area.removeEventListener("pointermove", this.onTilt);
    this.area.removeEventListener("pointerleave", this.onTiltLeave);
    for (const [index, mounted] of this.mounted) this.source.clear?.(index, mounted.page);
    this.mounted.clear();
    this.host.replaceChildren();
  }

  private go(target: number) {
    const to = Math.max(0, Math.min(target, this.total - 1));
    const interrupted = this.active !== null;
    this.finishActive();
    if (to === this.spread) return;
    const style = this.options.turnStyle();
    this.mountSpread(to);
    this.options.onFlip(anchorPage(to, this.source.count, this.source.spread));
    if (style === "none") {
      this.settle(to);
      return;
    }
    const flip = this.begin(to, style, interrupted ? FAST_FLIP_MS : FLIP_MS, false);
    void Promise.all(flip.animations.map((animation) => animation.finished)).then(
      () => {
        if (this.active === flip) this.settle(flip.to);
      },
      () => undefined,
    );
  }

  private begin(to: number, style: PageTurn, flipMs: number, scrub: boolean): ActiveFlip {
    const from = this.spread;
    const roles = flipRoles(from, to, this.source.count, this.source.spread);
    const slide = style === "slide";
    const duration = slide ? SLIDE_MS : flipMs;
    const timing: KeyframeAnimationOptions = {
      duration,
      easing: scrub ? "linear" : slide ? SLIDE_EASE : FLIP_EASE,
      fill: "both",
    };
    this.showBoard(from, to);
    for (const [index, mounted] of this.mounted) {
      const role = [roles.stay, roles.under, roles.front, roles.back].includes(index);
      mounted.wrap.style.visibility = role ? "" : "hidden";
    }
    const animations: Animation[] = [];
    const animate = (
      index: number | null,
      layer: number,
      wrap: Keyframe[] | null,
      shade: Keyframe[] | null,
    ) => {
      if (index === null) return;
      const mounted = this.mounted.get(index);
      if (!mounted) return;
      mounted.wrap.style.zIndex = String(layer);
      if (wrap) animations.push(mounted.wrap.animate(wrap, timing));
      if (shade) animations.push(mounted.shade.animate(shade, timing));
    };
    if (slide) {
      const shift = roles.direction * SLIDE_SHIFT;
      const out = [
        { transform: "translateX(0)", opacity: 1 },
        { transform: `translateX(${-shift}px)`, opacity: 0 },
      ];
      const into = [
        { transform: `translateX(${shift}px)`, opacity: 0 },
        { transform: "translateX(0)", opacity: 1 },
      ];
      animate(roles.stay, 1, out, null);
      animate(roles.front, 1, out, null);
      animate(roles.under, 2, into, null);
      animate(roles.back, 2, into, null);
    } else {
      const sign = (index: number) => (placementOf(index, this.source.spread) === "left" ? 1 : -1);
      animate(roles.stay, 1, null, [{ opacity: 0 }, { opacity: 0.28 }]);
      animate(roles.under, 1, null, [{ opacity: 0.42 }, { opacity: 0 }]);
      if (roles.front !== null) {
        const turn = sign(roles.front) * 180;
        animate(
          roles.front,
          3,
          [{ transform: "rotateY(0deg)" }, { transform: `rotateY(${turn}deg)` }],
          [{ opacity: 0 }, { opacity: 0.5 }],
        );
      }
      if (roles.back !== null) {
        const turn = sign(roles.back) * 180;
        animate(
          roles.back,
          4,
          [{ transform: `rotateY(${turn}deg)` }, { transform: "rotateY(0deg)" }],
          [{ opacity: 0.5 }, { opacity: 0 }],
        );
      }
    }
    const flip = { from, to, roles, animations, duration };
    this.active = flip;
    this.host.classList.add("turning");
    return flip;
  }

  private finishActive() {
    const flip = this.active;
    if (!flip) return;
    this.settle(flip.to);
  }

  private settle(spread: number) {
    const animations = this.active?.animations ?? [];
    this.active = null;
    this.spread = spread;
    this.host.classList.remove("turning");
    this.mountSpread(spread);
    const { left, right } = pagesOf(spread, this.source.count, this.source.spread);
    for (const [index, mounted] of this.mounted) {
      const visible = index === left || index === right;
      mounted.wrap.style.visibility = visible ? "" : "hidden";
      mounted.wrap.style.zIndex = "1";
    }
    for (const animation of animations) animation.cancel();
    this.showBoard(spread, spread);
    this.evict(spread);
    this.schedulePrefetch();
  }

  private showBoard(from: number, to: number) {
    const { count, spread, width } = this.source;
    const a = pagesOf(from, count, spread);
    const b = pagesOf(to, count, spread);
    const hasLeft = spread && (a.left !== null || b.left !== null);
    const hasRight = a.right !== null || b.right !== null;
    const offset = spread && !hasLeft ? width : 0;
    const span = (hasLeft ? width : 0) + (hasRight ? width : 0) || width;
    this.board.style.left = `${offset}px`;
    this.board.style.width = `${span}px`;
    const anchor = pagesOf(to, count, spread);
    const read = anchor.left ?? anchor.right ?? 0;
    const remaining = count - 1 - (anchor.right ?? anchor.left ?? 0);
    const readDepth = stackDepth(read);
    const remainingDepth = stackDepth(remaining);
    const leftDepth = spread && hasLeft ? readDepth : remainingDepth;
    const rightDepth = hasRight ? remainingDepth : readDepth;
    this.tilt.style.setProperty("--edge-left", `${leftDepth}px`);
    this.tilt.style.setProperty("--edge-right", `${rightDepth}px`);
    this.tilt.style.setProperty("--edge-max", `${Math.max(leftDepth, rightDepth, 2)}px`);
    this.tilt.style.setProperty("--edge-left-x", `${offset}px`);
  }

  private mountSpread(spread: number) {
    const { left, right } = pagesOf(spread, this.source.count, this.source.spread);
    if (left !== null) this.mount(left);
    if (right !== null) this.mount(right);
  }

  private schedulePrefetch() {
    clearTimeout(this.prefetchTimer);
    this.prefetchTimer = window.setTimeout(this.prefetchNext, PREFETCH_DELAY_MS);
  }

  private readonly prefetchNext = () => {
    const anchor = anchorPage(this.spread, this.source.count, this.source.spread);
    const { behind, ahead } = this.options.window();
    const order = prefetchOrder(anchor, behind, ahead, this.source.count);
    const next = order.find((index) => !this.mounted.has(index));
    if (next === undefined) return;
    this.mount(next);
    this.prefetchTimer = window.setTimeout(this.prefetchNext, PREFETCH_STEP_MS);
  };

  private evict(spread: number) {
    const anchor = anchorPage(spread, this.source.count, this.source.spread);
    const { keep } = this.options.window();
    for (const [index, mounted] of this.mounted) {
      if (Math.abs(index - anchor) <= keep) continue;
      this.source.clear?.(index, mounted.page);
      mounted.wrap.remove();
      this.mounted.delete(index);
    }
  }

  private mount(index: number) {
    if (index < 0 || index >= this.source.count || this.mounted.has(index)) return;
    const placement = placementOf(index, this.source.spread);
    const wrap = div(`book3d-page book3d-${placement}${this.source.isHard?.(index) ? " book3d-hard" : ""}`);
    wrap.style.visibility = "hidden";
    if (placement === "right" && this.source.spread) wrap.style.left = `${this.source.width}px`;
    const page = div(`flip-page ${this.source.pageClass?.(index) ?? ""}`.trim());
    const shade = div("book3d-shade");
    wrap.append(page, shade);
    this.pages.append(wrap);
    this.mounted.set(index, { wrap, page, shade });
    void this.source.fill(index, page);
  }

  private pointerX(clientX: number): number {
    const rect = this.pages.getBoundingClientRect();
    return rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    this.suppressClick = false;
    if (event.button !== 0 || this.press) return;
    const x = this.pointerX(event.clientX);
    const direction: 1 | -1 = x >= 0.5 ? 1 : -1;
    const zone = this.source.spread ? MOUSE_GRAB_ZONE / 2 : MOUSE_GRAB_ZONE;
    const grab = event.pointerType !== "mouse" || (direction === 1 ? x > 1 - zone : x < zone);
    this.press = {
      pointerId: event.pointerId,
      x0: event.clientX,
      y0: event.clientY,
      t0: event.timeStamp,
      direction,
      grab,
      moved: false,
      dragging: false,
      progress: 0,
    };
  };

  private readonly onPointerMove = (event: PointerEvent) => {
    const press = this.press;
    if (!press || press.pointerId !== event.pointerId) return;
    const dx = event.clientX - press.x0;
    const dy = event.clientY - press.y0;
    if (Math.hypot(dx, dy) > 6) press.moved = true;
    if (!press.dragging) {
      const horizontal = Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2;
      if (!press.grab || !horizontal || dx * press.direction > 0) return;
      this.finishActive();
      const to = this.spread + press.direction;
      if (to < 0 || to >= this.total || this.options.turnStyle() === "none") {
        this.press = null;
        return;
      }
      this.mountSpread(to);
      const flip = this.begin(to, this.options.turnStyle(), FLIP_MS, true);
      for (const animation of flip.animations) animation.pause();
      press.dragging = true;
      window.getSelection()?.removeAllRanges();
      this.pages.setPointerCapture(event.pointerId);
      this.host.classList.add("dragging");
    }
    const flip = this.active;
    if (!flip) return;
    const travel = this.pages.getBoundingClientRect().width * (this.source.spread ? 0.8 : 1);
    press.progress = dragProgress(dx, press.direction, travel);
    for (const animation of flip.animations) animation.currentTime = press.progress * flip.duration;
    event.preventDefault();
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    const press = this.press;
    if (!press || press.pointerId !== event.pointerId) return;
    this.press = null;
    this.suppressClick = press.moved;
    if (!press.dragging) return;
    this.host.classList.remove("dragging");
    const elapsed = Math.max(1, event.timeStamp - press.t0);
    const velocity = (event.clientX - press.x0) / elapsed;
    this.release(shouldCompleteDrag(press.progress, velocity, press.direction));
  };

  private readonly onPointerCancel = (event: PointerEvent) => {
    const press = this.press;
    if (!press || press.pointerId !== event.pointerId) return;
    this.press = null;
    this.host.classList.remove("dragging");
    if (press.dragging) this.release(false);
  };

  private release(complete: boolean) {
    const flip = this.active;
    if (!flip) return;
    if (complete) this.options.onFlip(anchorPage(flip.to, this.source.count, this.source.spread));
    for (const animation of flip.animations) {
      if (complete) animation.play();
      else animation.reverse();
    }
    void Promise.all(flip.animations.map((animation) => animation.finished)).then(
      () => {
        if (this.active !== flip) return;
        if (complete) this.settle(flip.to);
        else this.rollback(flip);
      },
      () => undefined,
    );
  }

  private rollback(flip: ActiveFlip) {
    this.active = { ...flip, to: flip.from };
    this.settle(flip.from);
  }

  private readonly onClick = (event: MouseEvent) => {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    if (event.target instanceof Element && event.target.closest("a")) {
      this.options.onPageClick(event);
      return;
    }
    if (window.getSelection()?.toString()) return;
    const x = this.pointerX(event.clientX);
    if (!this.source.spread && x > 1 / 3 && x < 2 / 3) return;
    event.preventDefault();
    if (x >= 0.5) this.next();
    else this.prev();
  };

  private readonly onTilt = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || this.options.light() || this.press?.dragging) return;
    const rect = this.host.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const y = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    this.scheduleTilt(clampUnit(x), clampUnit(y));
  };

  private readonly onTiltLeave = () => this.scheduleTilt(0, 0);

  private scheduleTilt(x: number, y: number) {
    this.tiltTarget = { x, y };
    if (this.tiltFrame) return;
    this.tiltFrame = requestAnimationFrame(() => {
      this.tiltFrame = 0;
      this.host.style.setProperty("--tilt-x", this.tiltTarget.x.toFixed(3));
      this.host.style.setProperty("--tilt-y", this.tiltTarget.y.toFixed(3));
    });
  }
}

function div(className: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = className;
  return element;
}

function clampUnit(value: number): number {
  return Math.max(-1, Math.min(1, value));
}
