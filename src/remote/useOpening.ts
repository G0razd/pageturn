import { useCallback, useRef, useState } from "react";
import type { AskPassword } from "../book/types.ts";
import { usePasswordQuestion } from "../ui/usePasswordQuestion.ts";

interface Opening {
  text: string;
  fraction: number | null;
}

export interface OpeningTask {
  signal: AbortSignal;
  show(text: string, fraction?: number | null): void;
  askPassword: AskPassword;
}

interface OpeningOptions {
  initialText: string | null;
  canLeave: boolean;
  onLeave(): void;
  onError(failure: unknown): void;
}

export function useOpening({ initialText, canLeave, onLeave, onError }: OpeningOptions) {
  const [opening, setOpening] = useState<Opening | null>(() =>
    initialText === null ? null : { text: initialText, fraction: null },
  );
  const { question, askUntil } = usePasswordQuestion();
  const current = useRef<AbortController | null>(null);
  const handlers = useRef({ onLeave, onError });
  handlers.current = { onLeave, onError };

  const abandon = useCallback(() => {
    if (!current.current) return;
    current.current.abort();
    current.current = null;
    setOpening(null);
  }, []);

  const leave = useCallback(() => {
    abandon();
    handlers.current.onLeave();
  }, [abandon]);

  const run = useCallback(
    async (text: string, open: (task: OpeningTask) => Promise<void>) => {
      current.current?.abort();
      const control = new AbortController();
      current.current = control;
      const { signal } = control;
      const show = (next: string, fraction: number | null = null) => {
        if (!signal.aborted) setOpening({ text: next, fraction });
      };
      show(text);
      try {
        await open({ signal, show, askPassword: askUntil(signal, canLeave ? leave : undefined) });
      } catch (failure) {
        if (!signal.aborted) handlers.current.onError(failure);
      } finally {
        if (current.current === control) {
          current.current = null;
          setOpening(null);
        }
      }
    },
    [askUntil, canLeave, leave],
  );

  return { opening, question, askUntil, run, abandon, leave };
}
