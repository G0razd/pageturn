import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { PageSource } from "./bookEngine.ts";
import { holdFinger } from "./holdFinger.ts";
import { isSideways, swipeDirection } from "./spreads.ts";
import { mayTurn, zoomScale } from "./zoom.ts";

type Direction = 1 | -1;

interface Press {
  pointerId: number;
  x: number;
  y: number;
  at: number;
  drawing: PageSource | null;
}

export function useHeldSwipe(
  area: RefObject<HTMLElement | null>,
  drawing: PageSource | null,
  turn: (direction: Direction) => void,
) {
  const turnRef = useRef(turn);
  turnRef.current = turn;
  const shown = useRef<PageSource | null>(null);
  const wasDrawn = useRef(false);
  const held = useRef<Direction | null>(null);

  useLayoutEffect(() => {
    shown.current = drawing;
    if (!drawing) return;
    wasDrawn.current = true;
    const direction = held.current;
    held.current = null;
    if (direction) turnRef.current(direction);
  }, [drawing]);

  useEffect(() => {
    const stage = area.current?.closest<HTMLElement>(".pt-stage") ?? area.current;
    if (!stage) return;
    let press: Press | null = null;
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      press = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        at: event.timeStamp,
        drawing: shown.current,
      };
      if (!shown.current) holdFinger(stage, event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (press?.pointerId !== event.pointerId || stage.hasPointerCapture(event.pointerId)) return;
      if (isSideways(event.clientX - press.x, event.clientY - press.y)) holdFinger(stage, event.pointerId);
    };
    const onUp = (event: PointerEvent) => {
      if (press?.pointerId !== event.pointerId) return;
      const { x, y, at, drawing: pressed } = press;
      press = null;
      const engineHasIt = shown.current !== null && shown.current === pressed;
      if (engineHasIt || !wasDrawn.current || !mayTurn(true, zoomScale())) return;
      const direction = swipeDirection({
        dx: event.clientX - x,
        dy: event.clientY - y,
        ms: event.timeStamp - at,
        width: stage.clientWidth,
      });
      if (!direction) return;
      if (shown.current) turnRef.current(direction);
      else held.current = direction;
    };
    const onCancel = (event: PointerEvent) => {
      if (press?.pointerId === event.pointerId) press = null;
    };
    stage.addEventListener("pointerdown", onDown);
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerup", onUp);
    stage.addEventListener("pointercancel", onCancel);
    return () => {
      stage.removeEventListener("pointerdown", onDown);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerup", onUp);
      stage.removeEventListener("pointercancel", onCancel);
    };
  }, [area]);
}
