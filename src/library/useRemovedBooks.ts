import { useCallback, useEffect, useRef, useState } from "react";
import { UNDO_MS } from "./removal.ts";
import { markRemoved, purgeExpired, purgeRemoved, restoreBook, type LibraryEntry } from "./store.ts";

export interface RemovedBooks {
  removed: LibraryEntry[];
  remove(entry: LibraryEntry): void;
  restore(entry: LibraryEntry): void;
}

const ignore = () => undefined;

export function useRemovedBooks(onChange: () => void): RemovedBooks {
  const [removed, setRemoved] = useState<LibraryEntry[]>([]);
  const timers = useRef(new Map<string, number>());

  const forget = useCallback((id: string) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setRemoved((entries) => entries.filter((entry) => entry.id !== id));
  }, []);

  const purge = useCallback(
    (id: string) => {
      forget(id);
      void purgeRemoved([id]).catch(ignore);
    },
    [forget],
  );

  useEffect(() => {
    const sweep = () => void purgeExpired(Date.now()).catch(ignore);
    sweep();
    const later = window.setTimeout(sweep, UNDO_MS);
    return () => window.clearTimeout(later);
  }, []);

  const remove = useCallback(
    (entry: LibraryEntry) => {
      forget(entry.id);
      setRemoved((entries) => [...entries, entry]);
      timers.current.set(
        entry.id,
        window.setTimeout(() => purge(entry.id), UNDO_MS),
      );
      void markRemoved(entry.id, Date.now()).catch(ignore).then(onChange);
    },
    [forget, purge, onChange],
  );

  const restore = useCallback(
    (entry: LibraryEntry) => {
      forget(entry.id);
      void restoreBook(entry.id).catch(ignore).then(onChange);
    },
    [forget, onChange],
  );

  return { removed, remove, restore };
}
