import { useSyncExternalStore } from "react";
import type { SyncClient } from "./client.ts";

export const useSyncView = ({ subscribe, snapshot }: SyncClient) => useSyncExternalStore(subscribe, snapshot);
