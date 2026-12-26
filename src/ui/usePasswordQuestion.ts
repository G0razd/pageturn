import { useCallback, useState } from "react";
import type { AskPassword } from "../book/types.ts";

export interface PasswordQuestion {
  wrong: boolean;
  answer(password: string): void;
  leave?(): void;
}

export function usePasswordQuestion() {
  const [questions, setQuestions] = useState<PasswordQuestion[]>([]);

  const askUntil = useCallback(
    (signal: AbortSignal, leave?: () => void): AskPassword =>
      (wrong) =>
        new Promise((resolve, reject) => {
          signal.throwIfAborted();
          const close = () => {
            signal.removeEventListener("abort", giveUp);
            setQuestions((open) => open.filter((other) => other !== question));
          };
          const giveUp = () => {
            close();
            reject(signal.reason);
          };
          const question: PasswordQuestion = {
            wrong,
            answer(password) {
              close();
              resolve(password);
            },
            leave,
          };
          signal.addEventListener("abort", giveUp);
          setQuestions((open) => [...open, question]);
        }),
    [],
  );

  return { question: questions.at(-1) ?? null, askUntil };
}
