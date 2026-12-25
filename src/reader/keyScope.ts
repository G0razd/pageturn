import { useCallback, useEffect, useRef, type RefObject } from "react";

export const hearsKey = (scope: Element, engaged: boolean, target: EventTarget | null) =>
  engaged && (target === document.body || (target instanceof Node && scope.contains(target)));

export function useKeyScope(root: RefObject<HTMLElement | null>, contained: boolean) {
  const engaged = useRef(false);

  useEffect(() => {
    if (!contained) return;
    const track = (event: Event) => {
      engaged.current = event.target instanceof Node && root.current?.contains(event.target) === true;
    };
    document.addEventListener("pointerdown", track, true);
    document.addEventListener("focusin", track, true);
    return () => {
      document.removeEventListener("pointerdown", track, true);
      document.removeEventListener("focusin", track, true);
    };
  }, [root, contained]);

  return useCallback(
    (target: EventTarget | null) =>
      !contained || (root.current !== null && hearsKey(root.current, engaged.current, target)),
    [root, contained],
  );
}
