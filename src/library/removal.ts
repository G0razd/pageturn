export const UNDO_MS = 8000;

export const isExpired = (removedAt: number, now: number) => Math.abs(now - removedAt) >= UNDO_MS;
