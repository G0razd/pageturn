import { useCallback, useState } from "react";
import type { AskPassword } from "../book/types.ts";

export interface PasswordQuestion {
  wrong: boolean;
  answer(password: string): void;
  leave?(): void;
}

export function usePasswordQuestion() {
  const [question, setQuestion] = useState<PasswordQuestion | null>(null);

  const askUntil = useCallback(
    (signal: AbortSignal, leave?: () => void): AskPassword =>
      (wrong) =>
        new Promise((resolve, reject) => {
          signal.throwIfAborted();
          const close = () => {
            signal.removeEventListener("abort", giveUp);
            setQuestion(null);
          };
          const giveUp = () => {
            close();
            reject(signal.reason);
          };
          setQuestion({
            wrong,
            answer(password) {
              close();
              resolve(password);
            },
            leave,
          });
          signal.addEventListener("abort", giveUp);
        }),
    [],
  );

  return { question, askUntil };
}
