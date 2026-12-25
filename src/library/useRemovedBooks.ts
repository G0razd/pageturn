import { useCallback, useEffect, useRef, useState } from "react";
import { UNDO_MS } from "./removal.ts";
import {
  deleteBook,
  markRemoved,
  purgeExpired,
  purgeRemoved,
  restoreBook,
  type LibraryEntry,
} from "./store.ts";

export interface RemovedBooks {
  removed: LibraryEntry[];
  remove(entry: LibraryEntry): void;
  bringBack(matches: (entry: LibraryEntry) => boolean): void;
  hold(id: string, held: boolean): void;
}

interface Removal {
  entry: LibraryEntry;
  timer?: number;
  finish(): Promise<void>;
}

const ignore = () => undefined;

export function useRemovedBooks(onChange: () => void): RemovedBooks {
  const [removed, setRemoved] = useState<LibraryEntry[]>([]);
  const removals = useRef(new Map<string, Removal>());

  const show = useCallback(() => setRemoved([...removals.current.values()].map(({ entry }) => entry)), []);

  const forget = useCallback(
    (id: string) => {
      window.clearTimeout(removals.current.get(id)?.timer);
      removals.current.delete(id);
      show();
    },
    [show],
  );

  const hold = useCallback(
    (id: string, held: boolean) => {
      const removal = removals.current.get(id);
      if (!removal) return;
      window.clearTimeout(removal.timer);
      if (held) return;
      removal.timer = window.setTimeout(() => {
        forget(id);
        void removal.finish().catch(ignore).then(onChange);
      }, UNDO_MS);
    },
    [forget, onChange],
  );

  useEffect(() => {
    const sweep = () => void purgeExpired(Date.now()).catch(ignore);
    sweep();
    const later = window.setTimeout(sweep, UNDO_MS);
    return () => window.clearTimeout(later);
  }, []);

  const remove = useCallback(
    (entry: LibraryEntry) => {
      const { id } = entry;
      const removedAt = Date.now();
      const marked = markRemoved(id, removedAt).then(
        () => true,
        () => false,
      );
      forget(id);
      removals.current.set(id, {
        entry,
        finish: async () => ((await marked) ? purgeRemoved(id, removedAt) : deleteBook(id)),
      });
      hold(id, false);
      show();
      void marked.then(onChange);
    },
    [forget, hold, show, onChange],
  );

  const bringBack = useCallback(
    (matches: (entry: LibraryEntry) => boolean) => {
      for (const { entry } of [...removals.current.values()]) {
        if (!matches(entry)) continue;
        forget(entry.id);
        void restoreBook(entry.id).catch(ignore).then(onChange);
      }
    },
    [forget, onChange],
  );

  return { removed, remove, bringBack, hold };
}
