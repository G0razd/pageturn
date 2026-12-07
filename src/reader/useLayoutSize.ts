import { useEffect, useState, type CSSProperties, type RefObject } from "react";
import { fitScale, relayoutNeeded } from "./layout.ts";
import { useElementSize, type Size } from "./useElementSize.ts";

export function useLayoutSize(ref: RefObject<HTMLElement | null>): { layout: Size | null; fit: CSSProperties } {
  const size = useElementSize(ref);
  const [layout, setLayout] = useState<Size | null>(null);

  useEffect(() => {
    if (size && (!layout || relayoutNeeded(layout, size))) setLayout(size);
  }, [size, layout]);

  const scale = size && layout ? fitScale(layout, size) : 1;
  return { layout, fit: { "--pt-fit": scale } as CSSProperties };
}
