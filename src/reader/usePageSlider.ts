import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { keyStep, type PageStep } from "./pageKeys.ts";

const STEPS = 1000;

const toStep = (fraction: number) => Math.round(fraction * STEPS);

export function usePageSlider({
  fraction,
  onSeek,
  onStep,
}: {
  fraction: number;
  onSeek(fraction: number): void;
  onStep(step: PageStep): void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const waiting = useRef<number | null>(null);
  const keyHeld = useRef(false);
  const [asked, setAsked] = useState<number | null>(null);
  const shown = asked ?? fraction;

  const ask = (next: number | null) => {
    waiting.current = next;
    setAsked(next);
  };
  const askFor = (element: HTMLInputElement) => ask(Number(element.value) / STEPS);
  const goToAsked = () => {
    if (waiting.current !== null) onSeek(waiting.current);
    ask(null);
  };
  const forget = () => {
    keyHeld.current = false;
    ask(null);
  };

  const onChange = (element: HTMLInputElement) => {
    if (Number(element.value) !== toStep(shown)) askFor(element);
    if (!keyHeld.current) goToAsked();
  };
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;

  useEffect(() => {
    const element = input.current;
    if (!element) return;
    const listen = () => latestOnChange.current(element);
    element.addEventListener("change", listen);
    return () => element.removeEventListener("change", listen);
  }, []);

  return {
    shown,
    inputProps: {
      ref: input,
      min: 0,
      max: STEPS,
      value: toStep(shown),
      onInput: (event: FormEvent<HTMLInputElement>) => askFor(event.currentTarget),
      onPointerUp: (event: PointerEvent<HTMLInputElement>) => {
        goToAsked();
        event.currentTarget.blur();
      },
      onPointerCancel: forget,
      onBlur: forget,
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        keyHeld.current = true;
        const step = keyStep(event);
        if (!step) return;
        event.preventDefault();
        onStep(step);
      },
      onKeyUp: () => {
        keyHeld.current = false;
        goToAsked();
      },
    },
  };
}
