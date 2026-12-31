import { useCallback, useEffect } from "react";
import { UNDO_MS, useUndoList } from "../ui/useUndoList.ts";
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

const ignore = () => undefined;

export function useRemovedBooks(onChange: () => void): RemovedBooks {
  const { items: removed, waiting, add, forget, hold } = useUndoList<LibraryEntry>();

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
      const finish = async () => ((await marked) ? purgeRemoved(id, removedAt) : deleteBook(id));
      add(entry, () => void finish().catch(ignore).then(onChange));
      void marked.then(onChange);
    },
    [add, onChange],
  );

  const bringBack = useCallback(
    (matches: (entry: LibraryEntry) => boolean) => {
      for (const { id } of waiting().filter(matches)) {
        forget(id);
        void restoreBook(id).catch(ignore).then(onChange);
      }
    },
    [waiting, forget, onChange],
  );

  return { removed, remove, bringBack, hold };
}
