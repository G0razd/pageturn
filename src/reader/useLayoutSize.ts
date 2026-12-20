import { useEffect, useState, type CSSProperties, type RefObject } from "react";
import { fitScale, relayoutNeeded, type Stage } from "./layout.ts";
import { useElementSize, type Size } from "./useElementSize.ts";

const isTouch = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;

const stageOf = (size: Size): Stage => ({ ...size, viewportHeight: window.innerHeight });

export function useLayoutSize(ref: RefObject<HTMLElement | null>): {
  layout: Size | null;
  fit: CSSProperties;
} {
  const size = useElementSize(ref);
  const [layout, setLayout] = useState<Stage | null>(null);

  useEffect(() => {
    if (!size) return;
    setLayout((laidOut) => {
      const next = stageOf(size);
      return !laidOut || relayoutNeeded(laidOut, next, isTouch()) ? next : laidOut;
    });
  }, [size]);

  const scale = size && layout ? fitScale(layout, size) : 1;
  return { layout, fit: { "--pt-fit": scale } as CSSProperties };
}
