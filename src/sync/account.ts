import type { LibraryEntry } from "../library/store.ts";
import { bookOf, type SyncedBook } from "./book.ts";
import { isRemoved, isSameBook, mergeBooks } from "./merge.ts";

export interface SignedIn {
  token: string;
  markKey: string;
  email: string;
}

export interface Account extends SignedIn {
  cursor: number;
  clock: number;
  syncedAt: number | null;
  marks: Record<string, string>;
  books: Record<string, SyncedBook>;
  removals: Record<string, number>;
  seen: Record<string, number>;
}

export interface SyncAnswer {
  cursor: number;
  now: number;
  books: SyncedBook[];
}

const WRONG_CLOCK_MS = 120_000;

export const newAccount = ({ token, markKey, email }: SignedIn): Account => ({
  token,
  markKey,
  email,
  cursor: 0,
  clock: 0,
  syncedAt: null,
  marks: {},
  books: {},
  removals: {},
  seen: {},
});

export function withShelf(account: Account, entries: LibraryEntry[], now: number): Account {
  const shelf = new Set(entries.map(({ id }) => id));
  const marks = Object.fromEntries(Object.entries(account.marks).filter(([id]) => shelf.has(id)));
  const kept = new Set(Object.values(marks));
  const removals = Object.fromEntries(Object.entries(account.removals).filter(([mark]) => !kept.has(mark)));
  for (const mark of Object.values(account.marks))
    if (!kept.has(mark)) removals[mark] = account.seen[mark] ?? now;
  const seen: Record<string, number> = {};
  for (const { id, removedAt } of entries) {
    const mark = marks[id];
    if (mark) seen[mark] = Math.max(seen[mark] ?? 0, removedAt ?? now);
  }
  return { ...account, marks, removals, seen };
}

export function changesOf({ marks, books, removals, clock }: Account, entries: LibraryEntry[]): SyncedBook[] {
  const merged = new Map<string, SyncedBook>();
  const add = (book: SyncedBook) =>
    merged.set(book.mark, mergeBooks(merged.get(book.mark) ?? books[book.mark], book));
  for (const entry of entries) {
    const mark = marks[entry.id];
    if (mark && entry.removedAt === undefined) add(bookOf(entry, mark, clock));
  }
  for (const [mark, removedAt] of Object.entries(removals)) {
    const known = books[mark];
    if (known) add({ ...known, removedAt: removedAt + clock });
  }
  return [...merged.values()].filter((book) => !isSameBook(books[book.mark], book));
}

export const withoutSent = (removals: Account["removals"], known: Account["books"]) =>
  Object.fromEntries(Object.entries(removals).filter(([mark]) => !known[mark]));

const clockAfter = (kept: number, measured: number) =>
  Math.abs(measured - kept) < WRONG_CLOCK_MS ? kept : measured;

export const afterAnswer = (account: Account, { cursor, now, books }: SyncAnswer, at: number): Account => ({
  ...account,
  cursor,
  clock: clockAfter(account.clock, now - at),
  syncedAt: at,
  books: { ...account.books, ...Object.fromEntries(books.map((book) => [book.mark, book])) },
});

export function booksElsewhere({ marks, books, removals }: Account): SyncedBook[] {
  const here = new Set(Object.values(marks));
  return Object.values(books)
    .filter((book) => !isRemoved(book) && !here.has(book.mark) && removals[book.mark] === undefined)
    .sort((a, b) => b.openedAt - a.openedAt);
}
