import { PageFlip } from "page-flip/dist/js/page-flip.module.js";
import "page-flip/src/Style/stPageFlip.css";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { effectiveTurn, flipWindow, type PageTurn } from "../perf/policy.ts";

interface TurnSettings {
  flippingTime: number;
  drawShadow: boolean;
  showPageCorners: boolean;
}

interface FlipSettingsAccess {
  getSettings(): TurnSettings;
}

const TURN_SETTINGS: Record<PageTurn, TurnSettings> = {
  flip: { flippingTime: 700, drawShadow: true, showPageCorners: true },
  slide: { flippingTime: 240, drawShadow: false, showPageCorners: false },
  none: { flippingTime: 40, drawShadow: false, showPageCorners: false },
};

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

export interface FlipBookHandle {
  next(): void;
  prev(): void;
  turnTo(index: number): void;
  current(): number;
  pageElement(index: number): HTMLElement | undefined;
}

export function FlipBook({
  source,
  onFlip,
  onPageClick,
  turn,
  light,
  ref,
}: {
  source: PageSource;
  onFlip(index: number): void;
  onPageClick?(event: MouseEvent): void;
  turn: PageTurn;
  light: boolean;
  ref?: Ref<FlipBookHandle>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const book = useRef<PageFlip | null>(null);
  const pagesRef = useRef<HTMLElement[]>([]);
  const fillAroundRef = useRef<(index: number) => void>(() => undefined);
  const onFlipRef = useRef(onFlip);
  const onClickRef = useRef(onPageClick);
  onFlipRef.current = onFlip;
  onClickRef.current = onPageClick;
  const turnStyle = effectiveTurn(turn, light);
  const windowRef = useRef(flipWindow(light));
  windowRef.current = flipWindow(light);
  const turnStyleRef = useRef(turnStyle);
  turnStyleRef.current = turnStyle;

  useImperativeHandle(
    ref,
    () => ({
      next: () => book.current?.flipNext(),
      prev: () => book.current?.flipPrev(),
      turnTo: (index) => {
        const flip = book.current;
        if (!flip) return;
        const target = Math.max(0, Math.min(index, source.count - 1));
        if (turnStyleRef.current !== "none" && Math.abs(target - flip.getCurrentPageIndex()) <= 2)
          flip.flip(target);
        else flip.turnToPage(target);
        fillAroundRef.current(target);
        onFlipRef.current(target);
      },
      current: () => book.current?.getCurrentPageIndex() ?? 0,
      pageElement: (index) => pagesRef.current[index],
    }),
    [source],
  );

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const filled = new Set<number>();
    const pages = Array.from({ length: source.count }, (_, index) => {
      const div = document.createElement("div");
      div.className = `flip-page ${source.pageClass?.(index) ?? ""}`;
      div.dataset.density = source.isHard?.(index) ? "hard" : "soft";
      return div;
    });
    pagesRef.current = pages;

    const fillAround = (index: number) => {
      const { behind, ahead, keep } = windowRef.current;
      for (let offset = -behind; offset <= ahead; offset++) {
        const target = index + offset;
        if (target < 0 || target >= pages.length || filled.has(target)) continue;
        filled.add(target);
        void source.fill(target, pages[target]!);
      }
      for (const other of filled) {
        if (Math.abs(other - index) <= keep) continue;
        filled.delete(other);
        source.clear?.(other, pages[other]!);
        pages[other]!.replaceChildren();
      }
    };
    fillAroundRef.current = fillAround;

    const stage = document.createElement("div");
    element.replaceChildren(stage);
    const flip = new PageFlip(stage, {
      width: source.width,
      height: source.height,
      size: "fixed",
      startPage: source.startPage,
      showCover: true,
      usePortrait: true,
      autoSize: false,
      maxShadowOpacity: 0.4,
      mobileScrollSupport: false,
      clickEventForward: true,
      ...TURN_SETTINGS[turnStyleRef.current],
      swipeDistance: 24,
    });
    fillAround(source.startPage);
    flip.loadFromHTML(pages);
    flip.on("flip", (event) => {
      const index = Number(event.data);
      fillAround(index);
      onFlipRef.current(index);
    });
    book.current = flip;
    onFlipRef.current(flip.getCurrentPageIndex());

    const onClick = (event: MouseEvent) => onClickRef.current?.(event);
    stage.addEventListener("click", onClick);

    return () => {
      stage.removeEventListener("click", onClick);
      for (const index of filled) source.clear?.(index, pages[index]!);
      flip.destroy();
      book.current = null;
      element.replaceChildren();
    };
  }, [source]);

  useEffect(() => {
    const flip = book.current as unknown as FlipSettingsAccess | null;
    if (flip) Object.assign(flip.getSettings(), TURN_SETTINGS[turnStyle]);
  }, [turnStyle]);

  return (
    <div
      className="flipbook-stage"
      ref={host}
      style={{ width: source.spread ? source.width * 2 : source.width, height: source.height }}
    />
  );
}
