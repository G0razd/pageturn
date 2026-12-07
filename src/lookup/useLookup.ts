import { useEffect, useState } from "react";
import type { LookupLanguage } from "./language.ts";
import { isCached, lookup, type LookupKind, type LookupResult } from "./lookup.ts";

export type LookupState =
  | { status: "loading" }
  | { status: "offline" }
  | { status: "error" }
  | { status: "empty" }
  | { status: "ready"; result: LookupResult };

export function useLookup(
  kind: LookupKind,
  text: string,
  language: LookupLanguage,
  attempt: number,
): LookupState {
  const [state, setState] = useState<LookupState>({ status: "loading" });

  useEffect(() => {
    if (!navigator.onLine && !isCached(kind, text, language)) {
      setState({ status: "offline" });
      return;
    }
    const controller = new AbortController();
    setState({ status: "loading" });
    lookup(kind, text, language, controller.signal).then(
      (result) => setState(result ? { status: "ready", result } : { status: "empty" }),
      () => {
        if (!controller.signal.aborted) setState({ status: navigator.onLine ? "error" : "offline" });
      },
    );
    return () => controller.abort();
  }, [kind, text, language, attempt]);

  return state;
}
