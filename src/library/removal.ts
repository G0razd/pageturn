export const UNDO_MS = 8000;

export const isExpired = (removedAt: number | undefined, now: number) =>
  removedAt !== undefined && Math.abs(now - removedAt) >= UNDO_MS;
