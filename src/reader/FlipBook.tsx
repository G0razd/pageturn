import { PageFlip } from "page-flip/dist/js/page-flip.module.js";
import "page-flip/src/Style/stPageFlip.css";
import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

const RENDER_BEHIND = 3;
const RENDER_AHEAD = 6;
const KEEP_RENDERED = 14;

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
  ref,
}: {
  source: PageSource;
  onFlip(index: number): void;
  onPageClick?(event: MouseEvent): void;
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

  useImperativeHandle(
    ref,
    () => ({
      next: () => book.current?.flipNext(),
      prev: () => book.current?.flipPrev(),
      turnTo: (index) => {
        const flip = book.current;
        if (!flip) return;
        const target = Math.max(0, Math.min(index, source.count - 1));
        if (Math.abs(target - flip.getCurrentPageIndex()) <= 2) flip.flip(target);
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
      for (let offset = -RENDER_BEHIND; offset <= RENDER_AHEAD; offset++) {
        const target = index + offset;
        if (target < 0 || target >= pages.length || filled.has(target)) continue;
        filled.add(target);
        void source.fill(target, pages[target]!);
      }
      for (const other of filled) {
        if (Math.abs(other - index) <= KEEP_RENDERED) continue;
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
      drawShadow: true,
      flippingTime: 700,
      mobileScrollSupport: false,
      clickEventForward: true,
      showPageCorners: true,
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

  return (
    <div
      className="flipbook-stage"
      ref={host}
      style={{ width: source.spread ? source.width * 2 : source.width, height: source.height }}
    />
  );
}
