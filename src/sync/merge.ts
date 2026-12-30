import type { Place, SyncedBook } from "./book.ts";

const later = (a: number | null, b: number | null) => (a === null || b === null ? (a ?? b) : Math.max(a, b));

const newerPlace = (a: Place | null, b: Place | null) =>
  a && b ? (b.placedAt > a.placedAt ? b : a) : (a ?? b);

export const isRemoved = ({ removedAt, openedAt }: Pick<SyncedBook, "removedAt" | "openedAt">) =>
  removedAt !== null && removedAt >= openedAt;

const settled = (book: SyncedBook): SyncedBook =>
  isRemoved(book) ? { ...book, title: "", author: "", name: "", place: null } : { ...book, removedAt: null };

export function mergeBooks(stored: SyncedBook | undefined, sent: SyncedBook): SyncedBook {
  if (!stored) return settled(sent);
  const { title, author, name, format, size } = sent.openedAt > stored.openedAt ? sent : stored;
  return settled({
    mark: stored.mark,
    title,
    author,
    name,
    format,
    size,
    addedAt: Math.min(stored.addedAt, sent.addedAt),
    openedAt: Math.max(stored.openedAt, sent.openedAt),
    place: newerPlace(stored.place, sent.place),
    removedAt: later(stored.removedAt, sent.removedAt),
  });
}

const flat = ({ place, ...book }: SyncedBook): Record<string, unknown> => ({
  ...book,
  unit: place?.unit,
  progress: place?.progress,
  fraction: place?.fraction,
  units: place?.units,
  placedAt: place?.placedAt,
});

export function isSameBook(a: SyncedBook | undefined, b: SyncedBook) {
  if (!a) return false;
  const [left, right] = [flat(a), flat(b)];
  return Object.keys(right).every((key) => left[key] === right[key]);
}
