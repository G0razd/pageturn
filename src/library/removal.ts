import { UNDO_MS } from "../ui/useUndoList.ts";

export const isExpired = (removedAt: number, now: number) => Math.abs(now - removedAt) >= UNDO_MS;
