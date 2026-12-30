import { useCallback, useEffect, useRef, useState } from "react";
import type { SyncClient } from "./client.ts";

export type SyncParts = Omit<typeof import("./parts.ts"), "createClient"> & { client: SyncClient };

const LONGEST_WAIT_MS = 2000;

const atMost = (task: Promise<unknown>) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, LONGEST_WAIT_MS);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    task.then(done, done);
  });

const loadParts = import.meta.env.VITE_SYNC_URL ? () => import("./parts.ts") : null;

export function useSync(enabled: boolean, onEntries: () => void) {
  const [parts, setParts] = useState<SyncParts | null>(null);
  const loading = useRef<Promise<SyncClient> | null>(null);

  useEffect(() => {
    if (!loadParts || !enabled) return;
    let left = false;
    let stop = () => {};
    loading.current = loadParts().then(({ createClient, ...rest }) => {
      const client = createClient(import.meta.env.VITE_SYNC_URL, onEntries);
      if (left) return client;
      stop = client.start();
      setParts({ ...rest, client });
      return client;
    });
    loading.current.catch(() => undefined);
    return () => {
      left = true;
      stop();
    };
  }, [enabled, onEntries]);

  const arrive = useCallback(async () => {
    if (!loading.current) return false;
    await atMost(loading.current.then((client) => client.run()));
    return true;
  }, []);

  const catchUp = useCallback(async () => {
    if (loading.current) await atMost(loading.current.then((client) => client.catchUp()));
  }, []);

  const changed = useCallback(() => parts?.client.changed(), [parts]);

  return { parts, arrive, catchUp, changed };
}
