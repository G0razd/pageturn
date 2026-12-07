import { createStore, del, get, set, values } from "idb-keyval";
import type { Book, Location } from "../book/types.ts";

export interface LibraryEntry {
  id: string;
  name: string;
  title: string;
  author: string;
  format: Book["format"];
  size: number;
  addedAt: number;
  openedAt: number;
  cover?: string;
  location?: Location;
  fraction?: number;
  sourceUrl?: string;
}

const entries = createStore("pageturn-library", "entries");
const files = createStore("pageturn-files", "files");

export const entryId = (name: string, size: number) =>
  `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}-${size.toString(36)}`;

export async function listBooks(): Promise<LibraryEntry[]> {
  const all = await values<LibraryEntry>(entries);
  return all.sort((a, b) => b.openedAt - a.openedAt);
}

export const getEntry = (id: string) => get<LibraryEntry>(id, entries);

export const loadFile = (id: string) => get<Blob>(id, files);

export async function saveBook(
  file: Blob,
  name: string,
  book: Book,
  cover?: string,
  sourceUrl?: string,
): Promise<LibraryEntry> {
  const id = entryId(name, file.size);
  const existing = await getEntry(id);
  const now = Date.now();
  const entry: LibraryEntry = {
    id,
    name,
    title: book.title,
    author: book.author,
    format: book.format,
    size: file.size,
    addedAt: existing?.addedAt ?? now,
    openedAt: now,
    cover: cover ?? existing?.cover,
    location: existing?.location,
    fraction: existing?.fraction,
    sourceUrl: sourceUrl ?? existing?.sourceUrl,
  };
  await set(id, file, files);
  await set(id, entry, entries);
  void navigator.storage?.persist?.().catch(() => false);
  return entry;
}

export async function saveProgress(id: string, location: Location, fraction: number) {
  const entry = await getEntry(id);
  if (entry) await set(id, { ...entry, location, fraction, openedAt: Date.now() }, entries);
}

export async function removeBook(id: string) {
  await del(id, files);
  await del(id, entries);
}
