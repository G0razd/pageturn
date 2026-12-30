import { useCallback, useEffect, useRef, useState } from "react";
import publisher from "../../publisher.json";
import { bringBooks } from "../handover/bringBooks.ts";
import { sendAddress } from "../handover/route.ts";
import { LIBRARY_HASH } from "../library/shelf.ts";
import { isPackWaiting, onPack } from "./incoming.ts";
import { onNative, openOutside, startReceiving, stopReceiving } from "./bridge.ts";

type Bringing =
  | { step: "waiting" }
  | { step: "receiving"; fraction: number | null }
  | { step: "adding"; done: number; total: number }
  | { step: "done"; count: number; behind: string[]; settingsChanged: boolean }
  | { step: "failed" };

const WEB_APP = import.meta.env.VITE_WEB_APP ?? publisher.webApp;

export function useBringBooks(onBrought: () => void) {
  const [state, setState] = useState<Bringing>({ step: "waiting" });

  useEffect(() => {
    const stops = [
      onNative("receiving", (payload) => {
        const { loaded, total } = payload as { loaded: number; total: number };
        setState({ step: "receiving", fraction: total ? loaded / total : null });
      }),
      onNative("receiving-failed", () => setState({ step: "failed" })),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);

  const start = useCallback(async () => {
    setState({ step: "waiting" });
    try {
      await openOutside(sendAddress(WEB_APP, await startReceiving()));
    } catch {
      setState({ step: "failed" });
    }
  }, []);

  const add = useCallback(
    async (pack: Blob) => {
      try {
        const { brought, behind, settingsChanged } = await bringBooks(pack, (done, total) =>
          setState({ step: "adding", done, total }),
        );
        setState({ step: "done", count: brought, behind, settingsChanged });
      } catch {
        setState({ step: "failed" });
      }
      onBrought();
    },
    [onBrought],
  );

  const started = useRef(false);
  useEffect(() => {
    if (!started.current && !isPackWaiting()) void start();
    started.current = true;
    return onPack((pack) => void add(pack));
  }, [start, add]);

  const leave = useCallback(() => {
    void stopReceiving();
    window.location.replace(LIBRARY_HASH);
    if (state.step === "done" && state.settingsChanged) window.location.reload();
  }, [state]);

  return { state, start, leave };
}
