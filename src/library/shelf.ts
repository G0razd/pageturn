import { t } from "../i18n/translate.ts";
import type { LibraryEntry } from "./store.ts";

export const SORT_KEYS = ["recent", "title", "author", "progress"] as const;
export const LAYOUTS = ["grid", "list"] as const;

export type SortKey = (typeof SORT_KEYS)[number];
export type Layout = (typeof LAYOUTS)[number];

export interface ShelfPreferences {
  sort: SortKey;
  layout: Layout;
}

const DEFAULT_PREFERENCES: ShelfPreferences = { sort: "recent", layout: "grid" };

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const compareText = (a: string, b: string) => fold(a).localeCompare(fold(b));

export const progressPercent = (entry: Pick<LibraryEntry, "fraction">) =>
  Math.round(Math.min(1, Math.max(0, entry.fraction ?? 0)) * 100);

export function coverHue(title: string) {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}

export function coverBackground(title: string) {
  const hue = coverHue(title);
  return `linear-gradient(160deg, hsl(${hue} 42% 36%), hsl(${(hue + 24) % 360} 48% 20%))`;
}

export function filterBooks(books: LibraryEntry[], query: string) {
  const needle = fold(query);
  if (!needle) return books;
  return books.filter((entry) => fold(entry.title).includes(needle) || fold(entry.author).includes(needle));
}

export function sortBooks(books: LibraryEntry[], key: SortKey) {
  const byRecent = (a: LibraryEntry, b: LibraryEntry) => b.openedAt - a.openedAt;
  const compare: Record<SortKey, (a: LibraryEntry, b: LibraryEntry) => number> = {
    recent: byRecent,
    title: (a, b) => compareText(a.title, b.title) || byRecent(a, b),
    author: (a, b) => {
      if (!a.author !== !b.author) return a.author ? -1 : 1;
      return compareText(a.author, b.author) || compareText(a.title, b.title);
    },
    progress: (a, b) => progressPercent(b) - progressPercent(a) || byRecent(a, b),
  };
  return [...books].sort(compare[key]);
}

export const LIBRARY_HASH = "#/library";

export const isLibraryRoute = (hash: string) => hash === LIBRARY_HASH;

export const bookCountLabel = (count: number) => t("shelf.bookCount", { count });

export function formatCounts(books: LibraryEntry[]) {
  const counts = new Map<LibraryEntry["format"], number>();
  for (const entry of books) counts.set(entry.format, (counts.get(entry.format) ?? 0) + 1);
  return [...counts]
    .map(([format, count]) => ({ format, count }))
    .sort((a, b) => b.count - a.count || a.format.localeCompare(b.format));
}

export const filterByFormat = (books: LibraryEntry[], format: LibraryEntry["format"] | null) =>
  format ? books.filter((entry) => entry.format === format) : books;

export function continueReading(books: LibraryEntry[], limit: number) {
  return sortBooks(books, "recent")
    .filter((entry) => progressPercent(entry) < 100)
    .slice(0, limit);
}

export function parsePreferences(raw: string | null): ShelfPreferences {
  try {
    const value = JSON.parse(raw ?? "null") as Partial<ShelfPreferences> | null;
    return {
      sort: SORT_KEYS.find((key) => key === value?.sort) ?? DEFAULT_PREFERENCES.sort,
      layout: LAYOUTS.find((layout) => layout === value?.layout) ?? DEFAULT_PREFERENCES.layout,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

const STORAGE_KEY = "pageturn-shelf";

export function loadPreferences(): ShelfPreferences {
  try {
    return parsePreferences(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(preferences: ShelfPreferences) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    return;
  }
}
