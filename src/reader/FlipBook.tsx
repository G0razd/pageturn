import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type Ref } from "react";
import { effectiveTurn, flipWindow, type PageTurn } from "../perf/policy.ts";
import { BookEngine, type PageSource } from "./bookEngine.ts";
import "./book3d.css";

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
  focus = false,
  parallax = true,
  ref,
}: {
  source: PageSource;
  onFlip(index: number, byReader: boolean): void;
  onPageClick?(event: MouseEvent): void;
  turn: PageTurn;
  light: boolean;
  focus?: boolean;
  parallax?: boolean;
  ref?: Ref<FlipBookHandle>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<BookEngine | null>(null);
  const onFlipRef = useRef(onFlip);
  const onClickRef = useRef(onPageClick);
  const turnRef = useRef(effectiveTurn(turn, light, prefersReducedMotion()));
  const lightRef = useRef(light);
  const focusRef = useRef(focus);
  const parallaxRef = useRef(parallax);
  focusRef.current = focus;
  parallaxRef.current = parallax;
  onFlipRef.current = onFlip;
  onClickRef.current = onPageClick;
  turnRef.current = effectiveTurn(turn, light, prefersReducedMotion());
  lightRef.current = light;

  useImperativeHandle(
    ref,
    () => ({
      next: () => engine.current?.next(),
      prev: () => engine.current?.prev(),
      turnTo: (index) => engine.current?.turnTo(index),
      current: () => engine.current?.current() ?? 0,
      pageElement: (index) => engine.current?.pageElement(index),
    }),
    [],
  );

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const book = new BookEngine(element, {
      source,
      turnStyle: () => turnRef.current,
      window: () => flipWindow(lightRef.current),
      light: () => lightRef.current || prefersReducedMotion(),
      focus: () => focusRef.current,
      parallax: parallaxRef.current,
      onFlip: (index) => onFlipRef.current(index, engine.current !== null),
      onPageClick: (event) => onClickRef.current?.(event),
    });
    engine.current = book;
    return () => {
      book.destroy();
      engine.current = null;
    };
  }, [source]);

  useEffect(() => engine.current?.setParallax(parallax), [parallax]);

  const style = {
    width: source.spread ? source.width * 2 : source.width,
    height: source.height,
    "--board": source.caseColor,
  } as CSSProperties;

  return (
    <div
      className={`book3d${source.spread ? " book3d-spread" : " book3d-single"}`}
      ref={host}
      style={style}
    />
  );
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}
