import { useCallback, useEffect, useState, type RefObject } from "react";

export function useFullscreen(root: RefObject<HTMLElement | null>, contained: boolean) {
  const supported = typeof document !== "undefined" && document.fullscreenEnabled === true;
  const isActive = useCallback(
    () =>
      supported &&
      document.fullscreenElement !== null &&
      (!contained || document.fullscreenElement === root.current),
    [supported, contained, root],
  );
  const [active, setActive] = useState(isActive);
  useEffect(() => {
    if (!supported) return;
    const onChange = () => setActive(isActive());
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [supported, isActive]);
  const toggle = useCallback(() => {
    if (!supported) return;
    const target = contained ? root.current : document.documentElement;
    if (isActive()) void document.exitFullscreen();
    else void target?.requestFullscreen().catch(() => undefined);
  }, [supported, isActive, contained, root]);
  return { supported, active, toggle };
}
