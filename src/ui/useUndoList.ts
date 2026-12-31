import { useCallback, useRef, useState } from "react";

export const UNDO_MS = 8000;

export interface UndoList<T> {
  items: T[];
  waiting(): T[];
  add(item: T, onTimeUp?: () => void): void;
  forget(id: string): void;
  hold(id: string, held: boolean): void;
}

interface Entry<T> {
  item: T;
  timer?: number;
  onTimeUp?: () => void;
}

export function useUndoList<T extends { id: string }>(): UndoList<T> {
  const [items, setItems] = useState<T[]>([]);
  const entries = useRef(new Map<string, Entry<T>>());

  const waiting = useCallback(() => [...entries.current.values()].map(({ item }) => item), []);
  const show = useCallback(() => setItems(waiting()), [waiting]);

  const forget = useCallback(
    (id: string) => {
      window.clearTimeout(entries.current.get(id)?.timer);
      if (entries.current.delete(id)) show();
    },
    [show],
  );

  const hold = useCallback(
    (id: string, held: boolean) => {
      const entry = entries.current.get(id);
      if (!entry) return;
      window.clearTimeout(entry.timer);
      if (held) return;
      entry.timer = window.setTimeout(() => {
        forget(id);
        entry.onTimeUp?.();
      }, UNDO_MS);
    },
    [forget],
  );

  const add = useCallback(
    (item: T, onTimeUp?: () => void) => {
      forget(item.id);
      entries.current.set(item.id, { item, onTimeUp });
      hold(item.id, false);
      show();
    },
    [forget, hold, show],
  );

  return { items, waiting, add, forget, hold };
}
