import { useCallback, useEffect, useRef, useState } from "react";

export interface StoredChange<T> {
  stored: T;
  shown: T;
}

function read<T>(key: string, parse: (value: unknown) => T, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : parse(JSON.parse(stored));
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function useStored<T>(key: string, parse: (value: unknown) => T, follow: (shown: T, stored: T) => T) {
  const [value, setValue] = useState(() => read(key, parse, parse(null)));
  const latest = useRef(value);
  const unsaved = useRef(false);

  const show = useCallback((next: T) => {
    latest.current = next;
    setValue(next);
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key && event.key !== null) return;
      unsaved.current = false;
      show(follow(latest.current, read(key, parse, parse(null))));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, parse, follow, show]);

  const change = useCallback(
    (edit: (shown: T, stored: T) => StoredChange<T>) => {
      const shown = latest.current;
      const next = edit(shown, unsaved.current ? shown : read(key, parse, shown));
      unsaved.current = !write(key, next.stored);
      show(next.shown);
    },
    [key, parse, show],
  );

  return [value, change] as const;
}
