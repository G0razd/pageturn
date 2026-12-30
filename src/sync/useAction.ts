import { useCallback, useState } from "react";
import type { MessageKey } from "../i18n/messages/en.ts";
import { errorCode, type SyncErrorCode } from "./api.ts";

const ERROR_TEXTS: Record<SyncErrorCode, MessageKey> = {
  "bad-request": "sync.badEmail",
  "too-many-requests": "sync.tooManyTries",
  "too-many-books": "sync.full",
  "wrong-code": "sync.wrongCode",
  "code-expired": "sync.codeExpired",
  "mail-not-sent": "sync.mailNotSent",
  "signed-out": "sync.ended",
  offline: "sync.offline",
  failed: "sync.failed",
};

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey | null>(null);

  const act = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await task();
    } catch (error) {
      setProblem(ERROR_TEXTS[errorCode(error)]);
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, problem, setProblem, act };
}
