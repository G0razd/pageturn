import { useLayoutEffect, useRef } from "react";

const DRAWER = ".pt-drawer";

export function keyboardFocus(): HTMLElement | null {
  const focused = document.activeElement;
  return focused instanceof HTMLElement && focused.matches(":focus-visible") ? focused : null;
}

const isFocusLost = () => {
  const focused = document.activeElement;
  return !focused || focused === document.body || focused.closest(DRAWER) !== null;
};

export function useDrawerFocus(drawer: string | null) {
  const opener = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (drawer) {
      if (!isFocusLost()) opener.current = keyboardFocus();
      return;
    }
    if (isFocusLost()) opener.current?.focus({ preventScroll: true });
    opener.current = null;
  }, [drawer]);
}
