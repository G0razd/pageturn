import { placedAtOf, type LibraryEntry } from "../library/store.ts";

export interface Place {
  unit: number;
  progress: number;
  fraction: number;
  units: number | null;
  placedAt: number;
}

export interface SyncedBook {
  mark: string;
  title: string;
  author: string;
  name: string;
  format: string;
  size: number;
  addedAt: number;
  openedAt: number;
  place: Place | null;
  removedAt: number | null;
}

const LONGEST_TEXT = 500;

const text = (value: string | undefined) => (value ?? "").slice(0, LONGEST_TEXT);

const count = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0);

const share = (value: number | undefined) =>
  value !== undefined && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

function placeOf(entry: LibraryEntry, clock: number): Place | null {
  const placedAt = placedAtOf(entry);
  if (!entry.location || placedAt === 0) return null;
  return {
    unit: count(entry.location.unit),
    progress: share(entry.location.progress),
    fraction: share(entry.fraction),
    units: entry.units === undefined ? null : count(entry.units),
    placedAt: count(placedAt + clock),
  };
}

export const bookOf = (entry: LibraryEntry, mark: string, clock: number): SyncedBook => ({
  mark,
  title: text(entry.title),
  author: text(entry.author),
  name: text(entry.name),
  format: entry.format,
  size: count(entry.size),
  addedAt: count(entry.addedAt + clock),
  openedAt: count(entry.openedAt + clock),
  place: placeOf(entry, clock),
  removedAt: null,
});

export function withPlaceOf(
  entry: LibraryEntry,
  book: SyncedBook | undefined,
  clock: number,
): LibraryEntry | null {
  if (!book?.place) return null;
  const { unit, progress, fraction, units } = book.place;
  const placedAt = book.place.placedAt - clock;
  if (placedAt <= placedAtOf(entry)) return null;
  return {
    ...entry,
    location: { unit, progress },
    fraction,
    units: units ?? undefined,
    placedAt,
    openedAt: Math.max(entry.openedAt, book.openedAt - clock),
  };
}
