import { useEffect, useState, type RefObject } from "react";
import { scrollMoves, type ScrollMoves } from "./scrollMoves.ts";

const SHAPE_SETTLE_MS = 100;

export function useScrollMoves(
  scroller: RefObject<HTMLElement | null>,
  content?: RefObject<HTMLElement | null>,
): ScrollMoves {
  const [moves] = useState(() => scrollMoves());
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => moves.learnShape(element), SHAPE_SETTLE_MS);
    });
    observer.observe(element);
    if (content?.current) observer.observe(content.current);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [moves, scroller, content]);
  return moves;
}
