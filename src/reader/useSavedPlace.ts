import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Location } from "../book/types.ts";
import { positionSaver } from "./positionSaver.ts";
import type { ViewHandle, ViewPosition } from "./view.ts";

export type NewerPlace = Promise<Location | undefined>;

export function useSavedPlace({
  view,
  initial,
  onProgress,
  newerPlace,
}: {
  view: RefObject<ViewHandle | null>;
  initial: Location;
  onProgress(location: Location, fraction: number): NewerPlace | void;
  newerPlace?(): NewerPlace;
}) {
  const latest = useRef(initial);
  const opened = useRef(false);
  const callbacks = useRef({ onProgress, newerPlace });
  callbacks.current = { onProgress, newerPlace };

  const [saver] = useState(() => {
    const follow = async (answer: NewerPlace | void) => {
      const newer = await answer;
      if (!newer) return;
      own.drop();
      latest.current = newer;
      view.current?.navigate({ kind: "location", location: newer });
    };
    const own = positionSaver<ViewPosition>(
      ({ location, fraction }) => void follow(callbacks.current.onProgress(location, fraction)),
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

  const report = useCallback(
    (next: ViewPosition, byReader: boolean) => {
      if (opened.current && !byReader) return;
      opened.current = true;
      latest.current = next.location;
      saver.report(next);
    },
    [saver],
  );

  return { latest, report };
}
