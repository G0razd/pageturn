import type { FlipWindow, TurnStyle } from "../perf/policy.ts";
import { cornerYFor, curlStart, curlTravel, restCorner, type CurlSize, type Point } from "./curl.ts";
import { CurlTurn, type CurlLayer } from "./curlTurn.ts";
import { holdFinger } from "./holdFinger.ts";
import {
  anchorPage,
  dragDirection,
  dragProgress,
  flipRoles,
  isSideways,
  pagesOf,
  placementOf,
  prefetchOrder,
  shouldCompleteDrag,
  spreadCount,
  spreadOfPage,
  stackDepth,
  swipeDirection,
  tapDirection,
  type FlipRoles,
} from "./spreads.ts";
import { isEnlarged, mayTurn, zoomScale } from "./zoom.ts";

export interface PageSource {
  count: number;
  width: number;
  height: number;
  spread: boolean;
  startPage: number;
  caseColor?: string;
  fill(index: number, element: HTMLElement): void | Promise<void>;
  clear?(index: number, element: HTMLElement): void;
  isHard?(index: number): boolean;
  pageClass?(index: number): string;
}

export interface BookEngineOptions {
  source: PageSource;
  turnStyle(): TurnStyle;
  window(): FlipWindow;
  light(): boolean;
  focus(): boolean;
  parallax: boolean;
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
  curl: CurlTurn | null;
  curlBack: HTMLElement | null;
  peek: boolean;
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
  corner: Point;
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
const PEEL_MS = 200;
const PEEL_SIZE = 0.16;
const RELEASE_MS = 520;

export class BookEngine {
  private readonly host: HTMLElement;
  private readonly area: HTMLElement;
  private readonly stage: HTMLElement;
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
  private touch = false;
  private leaving: ActiveFlip | null = null;
  private tiltFrame = 0;
  private prefetchTimer = 0;
  private tiltTarget = { x: 0, y: 0 };
  private parallax = false;

  constructor(host: HTMLElement, options: BookEngineOptions) {
    this.host = host;
    this.area = host.parentElement ?? host;
    this.stage = host.closest<HTMLElement>(".pt-stage") ?? host;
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

    this.stage.addEventListener("pointerdown", this.onPointerDown);
    this.stage.addEventListener("pointermove", this.onPointerMove);
    this.stage.addEventListener("pointerup", this.onPointerUp);
    this.stage.addEventListener("pointercancel", this.onPointerCancel);
    this.host.addEventListener("click", this.onClick);
    this.host.addEventListener("pointerleave", this.onPagesLeave);
    window.visualViewport?.addEventListener("resize", this.onZoom);
    this.onZoom();
    this.setParallax(options.parallax);

    this.settle(this.spread);
    options.onFlip(this.current());
  }

  current(): number {
    return anchorPage(this.target(), this.source.count, this.source.spread);
  }

  pageElement(index: number): HTMLElement | undefined {
    return this.mounted.get(index)?.page;
  }

  next() {
    this.go(this.target() + 1);
  }

  prev() {
    this.go(this.target() - 1);
  }

  turnTo(index: number) {
    const page = Math.max(0, Math.min(index, this.source.count - 1));
    const target = spreadOfPage(page, this.source.spread);
    const shown = target === this.target();
    this.go(target);
    if (shown) this.options.onFlip(this.current());
  }

  setParallax(on: boolean) {
    if (on === this.parallax) return;
    this.parallax = on;
    if (on) {
      this.area.addEventListener("pointermove", this.onTilt);
      this.area.addEventListener("pointerleave", this.onTiltLeave);
      return;
    }
    this.area.removeEventListener("pointermove", this.onTilt);
    this.area.removeEventListener("pointerleave", this.onTiltLeave);
    cancelAnimationFrame(this.tiltFrame);
    this.tiltFrame = 0;
    this.host.style.removeProperty("--tilt-x");
    this.host.style.removeProperty("--tilt-y");
  }

  destroy() {
    if (this.press && this.touch) holdFinger(this.stage, this.press.pointerId);
    this.finishActive();
    cancelAnimationFrame(this.tiltFrame);
    clearTimeout(this.prefetchTimer);
    this.stage.removeEventListener("pointerdown", this.onPointerDown);
    this.stage.removeEventListener("pointermove", this.onPointerMove);
    this.stage.removeEventListener("pointerup", this.onPointerUp);
    this.stage.removeEventListener("pointercancel", this.onPointerCancel);
    this.host.removeEventListener("click", this.onClick);
    this.host.removeEventListener("pointerleave", this.onPagesLeave);
    window.visualViewport?.removeEventListener("resize", this.onZoom);
    this.setParallax(false);
    for (const [index, mounted] of this.mounted) this.source.clear?.(index, mounted.page);
    this.mounted.clear();
    this.host.replaceChildren();
  }

  private target(): number {
    const flip = this.active;
    if (!flip) return this.spread;
    return flip.peek ? flip.from : flip.to;
  }

  private styleFor(to: number): TurnStyle {
    const style = this.options.turnStyle();
    if (style !== "curl") return style;
    const roles = flipRoles(this.spread, to, this.source.count, this.source.spread);
    const hard = [roles.front, roles.back].some((index) => index !== null && this.source.isHard?.(index));
    return hard ? "book3d" : "curl";
  }

  private go(target: number) {
    const to = Math.max(0, Math.min(target, this.total - 1));
    const active = this.active;
    if (active?.peek && active.to === to && active.curl) {
      active.peek = false;
      this.options.onFlip(anchorPage(to, this.source.count, this.source.spread));
      this.finishCurl(active, true, FLIP_MS * 0.75);
      return;
    }
    const interrupted = active !== null && !active.peek;
    this.finishActive();
    if (to === this.spread) return;
    const style = this.styleFor(to);
    this.mountSpread(to);
    this.options.onFlip(anchorPage(to, this.source.count, this.source.spread));
    if (style === "none") {
      this.settle(to);
      return;
    }
    const flipMs = interrupted ? FAST_FLIP_MS : FLIP_MS;
    if (style === "curl") {
      const flip = this.beginCurl(to, this.source.height, false);
      void flip.curl!.animate(this.curlEnd(flip, true), flipMs, "arc").then((done) => {
        if (done && this.active === flip) this.settle(flip.to);
      });
      return;
    }
    const flip = this.begin(to, style, flipMs, false);
    void Promise.all(flip.animations.map((animation) => animation.finished)).then(
      () => {
        if (this.active === flip) this.settle(flip.to);
      },
      () => undefined,
    );
  }

  private curlSize(): CurlSize {
    return { width: this.source.width, height: this.source.height };
  }

  private curlEnd(flip: ActiveFlip, complete: boolean): Point {
    const cornerY = flip.curl?.cornerY ?? this.source.height;
    if (complete) return restCorner(true, cornerY, this.curlSize());
    return this.curlStartOf(flip.roles.direction, cornerY);
  }

  private curlStartOf(direction: 1 | -1, cornerY: number): Point {
    return curlStart(this.source.spread, direction === 1, cornerY, this.curlSize());
  }

  private beginCurl(to: number, cornerY: number, peek: boolean): ActiveFlip {
    const from = this.spread;
    const roles = flipRoles(from, to, this.source.count, this.source.spread);
    const { width, spread } = this.source;
    this.showBoard(from, to);
    const used = [roles.front, roles.back, roles.under, roles.stay];
    for (const [index, mounted] of this.mounted) {
      mounted.wrap.style.visibility = used.includes(index) ? "" : "hidden";
    }
    const layer = (index: number | null, z: number): CurlLayer | null => {
      if (index === null) return null;
      const mounted = this.mounted.get(index);
      if (!mounted) return null;
      mounted.wrap.style.zIndex = String(z);
      const left = placementOf(index, spread) === "left";
      return { wrap: mounted.wrap, shade: mounted.shade, origin: left ? -width : 0 };
    };
    const forward = roles.direction === 1;
    let curlBack: HTMLElement | null = null;
    let back = layer(roles.back, 4);
    if (!back && forward) {
      curlBack = div("book3d-page book3d-curl-back");
      const shade = div("book3d-shade");
      curlBack.append(shade);
      curlBack.style.zIndex = "4";
      curlBack.style.left = spread ? "0px" : `${-width}px`;
      this.pages.append(curlBack);
      back = { wrap: curlBack, shade, origin: -width };
    }
    const size = this.curlSize();
    const curl = new CurlTurn(
      {
        mirror: !forward,
        front: layer(roles.front, 3),
        back,
        revealed: layer(roles.under, 1),
        covered: layer(roles.stay, 1),
      },
      size,
      this.curlStartOf(roles.direction, cornerY),
      cornerY,
    );
    const flip: ActiveFlip = { from, to, roles, animations: [], duration: FLIP_MS, curl, curlBack, peek };
    this.active = flip;
    this.host.classList.add("turning");
    return flip;
  }

  private finishCurl(flip: ActiveFlip, complete: boolean, ms: number) {
    const curl = flip.curl;
    if (!curl) return;
    void curl.animate(this.curlEnd(flip, complete), ms, "line").then((done) => {
      if (!done || this.active !== flip) return;
      if (complete) this.settle(flip.to);
      else this.rollback(flip);
    });
  }

  private begin(to: number, style: TurnStyle, flipMs: number, scrub: boolean): ActiveFlip {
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
    const flip: ActiveFlip = {
      from,
      to,
      roles,
      animations,
      duration,
      curl: null,
      curlBack: null,
      peek: false,
    };
    this.active = flip;
    this.host.classList.add("turning");
    return flip;
  }

  private finishActive() {
    const flip = this.active;
    if (!flip) return;
    this.settle(flip.peek ? flip.from : flip.to);
  }

  private settle(spread: number) {
    const animations = this.active?.animations ?? [];
    this.active?.curl?.dispose();
    this.active?.curlBack?.remove();
    this.active = null;
    this.leaving = null;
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

  private readonly onZoom = () => this.host.classList.toggle("enlarged", isEnlarged(zoomScale()));

  private pointerX(clientX: number): number {
    const rect = this.pages.getBoundingClientRect();
    return rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
  }

  private leafPoint(clientX: number, clientY: number): Point {
    const { width, height, spread } = this.source;
    const rect = this.pages.getBoundingClientRect();
    const layoutWidth = spread ? width * 2 : width;
    const x = rect.width > 0 ? ((clientX - rect.left) * layoutWidth) / rect.width : 0;
    const y = rect.height > 0 ? ((clientY - rect.top) * height) / rect.height : 0;
    return { x: x - (spread ? width : 0), y };
  }

  private peelZone(event: PointerEvent): { to: number; cornerY: number } | null {
    const { width, height, spread } = this.source;
    const point = this.leafPoint(event.clientX, event.clientY);
    const zone = width * MOUSE_GRAB_ZONE;
    const zoneY = Math.min(height * 0.22, zone * 1.6);
    const cornerY = point.y < zoneY ? 0 : point.y > height - zoneY ? height : null;
    if (cornerY === null) return null;
    const leftEdge = spread ? -width : 0;
    const to =
      point.x > width - zone && point.x <= width
        ? this.spread + 1
        : point.x < leftEdge + zone && point.x >= leftEdge
          ? this.spread - 1
          : null;
    if (to === null || to < 0 || to >= this.total) return null;
    return { to, cornerY };
  }

  private hover(event: PointerEvent) {
    if (event.pointerType !== "mouse" || event.buttons !== 0) return;
    const active = this.active;
    if (active && !active.peek) return;
    const zone = this.peelZone(event);
    if (active) {
      const leaving = this.leaving === active;
      if (zone && zone.to === active.to) {
        if (leaving) this.peel(active);
        return;
      }
      if (!leaving) this.unpeel(active);
      return;
    }
    if (!zone || this.styleFor(zone.to) !== "curl") return;
    this.mountSpread(zone.to);
    this.peel(this.beginCurl(zone.to, zone.cornerY, true));
  }

  private peel(flip: ActiveFlip) {
    const curl = flip.curl;
    if (!curl) return;
    this.leaving = null;
    const size = this.curlSize();
    const peel = Math.min(size.width, size.height) * PEEL_SIZE;
    const corner = this.curlStartOf(flip.roles.direction, curl.cornerY);
    void curl.animate(
      { x: corner.x - peel, y: corner.y + (curl.cornerY === 0 ? peel : -peel) },
      PEEL_MS,
      "line",
    );
  }

  private unpeel(flip: ActiveFlip) {
    const curl = flip.curl;
    if (!curl) return;
    this.leaving = flip;
    void curl.animate(this.curlEnd(flip, false), PEEL_MS, "line").then((done) => {
      if (!done || this.active !== flip) return;
      this.leaving = null;
      this.settle(flip.from);
    });
  }

  private readonly onPagesLeave = () => {
    const active = this.active;
    if (active?.peek && this.leaving !== active && !this.press) this.unpeel(active);
  };

  private isOnBook(event: Event): boolean {
    return event.target instanceof Node && this.host.contains(event.target);
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && !this.isOnBook(event)) return;
    this.suppressClick = false;
    this.touch = event.pointerType !== "mouse";
    if (event.button !== 0 || this.press) return;
    const x = this.pointerX(event.clientX);
    const direction: 1 | -1 = x >= 0.5 ? 1 : -1;
    const zone = this.source.spread ? MOUSE_GRAB_ZONE / 2 : MOUSE_GRAB_ZONE;
    const inZone = this.touch || (direction === 1 ? x > 1 - zone : x < zone);
    const grab = inZone && mayTurn(this.touch, zoomScale());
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
      corner: { x: 0, y: 0 },
    };
  };

  private startDrag(press: Press, event: PointerEvent): boolean {
    const to = this.spread + press.direction;
    const active = this.active;
    const peeled = active?.peek && active.to === to && active.curl ? active : null;
    if (!peeled) this.finishActive();
    if (to < 0 || to >= this.total) return false;
    const style = this.styleFor(to);
    if (peeled?.curl) {
      peeled.peek = false;
      this.leaving = null;
      peeled.curl.stop();
      press.corner = peeled.curl.corner;
    } else if (style === "curl") {
      this.mountSpread(to);
      const start = this.leafPoint(press.x0, press.y0);
      const flip = this.beginCurl(to, cornerYFor(start.y, this.curlSize()), false);
      press.corner = flip.curl!.corner;
    } else {
      this.mountSpread(to);
      const flip = this.begin(to, style, FLIP_MS, true);
      for (const animation of flip.animations) animation.pause();
    }
    press.dragging = true;
    window.getSelection()?.removeAllRanges();
    (this.touch ? this.stage : this.pages).setPointerCapture(event.pointerId);
    this.host.classList.add("dragging");
    return true;
  }

  private readonly onPointerMove = (event: PointerEvent) => {
    const press = this.press;
    if (!press) {
      if (this.isOnBook(event)) this.hover(event);
      return;
    }
    if (press.pointerId !== event.pointerId) return;
    const dx = event.clientX - press.x0;
    const dy = event.clientY - press.y0;
    if (Math.hypot(dx, dy) > 6) press.moved = true;
    if (!press.dragging) {
      if (!press.grab || !isSideways(dx, dy) || this.options.turnStyle() === "none") return;
      press.direction = dragDirection(event.pointerType, dx, press.direction);
      if (dx * press.direction > 0) return;
      if (!this.startDrag(press, event)) {
        press.grab = false;
        return;
      }
    }
    const flip = this.active;
    if (!flip) return;
    if (flip.curl) {
      const start = this.leafPoint(press.x0, press.y0);
      const now = this.leafPoint(event.clientX, event.clientY);
      const mirror = flip.roles.direction === 1 ? 1 : -1;
      const origin = this.curlStartOf(flip.roles.direction, flip.curl.cornerY);
      const reach = this.source.spread ? 1 : (origin.x + this.source.width) / this.source.width;
      flip.curl.set({
        x: press.corner.x + (now.x - start.x) * mirror * reach,
        y: press.corner.y + (now.y - start.y),
      });
      press.progress = curlTravel(flip.curl.corner, origin, this.curlSize());
    } else {
      const travel = this.pages.getBoundingClientRect().width * (this.source.spread ? 0.8 : 1);
      press.progress = dragProgress(dx, press.direction, travel);
      for (const animation of flip.animations) animation.currentTime = press.progress * flip.duration;
    }
    event.preventDefault();
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    const press = this.press;
    if (!press || press.pointerId !== event.pointerId) return;
    this.press = null;
    this.suppressClick = press.moved;
    if (!press.dragging) {
      if (press.grab && this.touch && this.options.turnStyle() === "none") this.turnWithoutDrag(press, event);
      return;
    }
    this.host.classList.remove("dragging");
    const elapsed = Math.max(1, event.timeStamp - press.t0);
    const velocity = (event.clientX - press.x0) / elapsed;
    this.release(shouldCompleteDrag(press.progress, velocity, press.direction), press.progress);
  };

  private turnWithoutDrag(press: Press, event: PointerEvent) {
    const direction = swipeDirection({
      dx: event.clientX - press.x0,
      dy: event.clientY - press.y0,
      ms: event.timeStamp - press.t0,
      width: this.pages.getBoundingClientRect().width,
    });
    if (direction) this.go(this.target() + direction);
  }

  private readonly onPointerCancel = (event: PointerEvent) => {
    const press = this.press;
    if (!press || press.pointerId !== event.pointerId) return;
    this.press = null;
    this.host.classList.remove("dragging");
    if (press.dragging) this.release(false, press.progress);
  };

  private release(complete: boolean, progress: number) {
    const flip = this.active;
    if (!flip) return;
    if (complete) this.options.onFlip(anchorPage(flip.to, this.source.count, this.source.spread));
    if (flip.curl) {
      const remaining = complete ? 1 - progress : progress;
      this.finishCurl(flip, complete, Math.max(140, RELEASE_MS * remaining));
      return;
    }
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
    if (window.getSelection()?.toString() || !mayTurn(this.touch, zoomScale())) return;
    const direction = tapDirection(this.pointerX(event.clientX), {
      spread: this.source.spread,
      focus: this.options.focus(),
      touch: this.touch,
    });
    if (direction === null) return;
    event.preventDefault();
    if (direction === 1) this.next();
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
