import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Location } from "../book/types.ts";
import { positionSaver } from "./positionSaver.ts";
import type { ViewHandle, ViewPosition } from "./view.ts";

const LONGEST_JUMP_MS = 10_000;
const ARRIVAL_MS = 2500;

export type NewerPlace = Promise<Location | undefined>;

export function useSavedPlace({
  view,
  initial,
  onProgress,
  newerPlace,
}: {
  view: RefObject<ViewHandle | null>;
  initial: Location;
  onProgress(location: Location, fraction: number, moved: boolean): NewerPlace | void;
  newerPlace?(): NewerPlace;
}) {
  const latest = useRef(initial);
  const opened = useRef(false);
  const moved = useRef(false);
  const arrival = useRef<{ jumpedAt: number; since: number | null } | null>(null);
  const callbacks = useRef({ onProgress, newerPlace });
  callbacks.current = { onProgress, newerPlace };

  const [saver] = useState(() => {
    const follow = async (answer: NewerPlace | void) => {
      const newer = await answer;
      if (!newer) return;
      own.drop();
      latest.current = newer;
      moved.current = false;
      arrival.current = { jumpedAt: Date.now(), since: null };
      view.current?.navigate({ kind: "location", location: newer });
    };
    const own = positionSaver<ViewPosition>(
      ({ location, fraction }) =>
        void follow(callbacks.current.onProgress(location, fraction, moved.current)),
    );
    return { ...own, catchUp: () => void follow(callbacks.current.newerPlace?.()) };
  });

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") saver.flush();
      else saver.catchUp();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", saver.catchUp);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", saver.catchUp);
      saver.flush();
    };
  }, [saver]);

  const isArriving = () => {
    if (!arrival.current) return false;
    const now = Date.now();
    if (arrival.current.since === null && now - arrival.current.jumpedAt < LONGEST_JUMP_MS)
      arrival.current.since = now;
    if (arrival.current.since !== null && now - arrival.current.since < ARRIVAL_MS) return true;
    arrival.current = null;
    return false;
  };

  const report = useCallback(
    (next: ViewPosition, byReader: boolean) => {
      if (opened.current && !byReader) return;
      opened.current = true;
      if (!isArriving()) moved.current ||= byReader;
      latest.current = next.location;
      saver.report(next);
    },
    [saver],
  );

  return { latest, report };
}
