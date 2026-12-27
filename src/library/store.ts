import { createStore, del, get, promisifyRequest, set, values } from "idb-keyval";
import type { Book, Location } from "../book/types.ts";
import { isExpired } from "./removal.ts";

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
  removedAt?: number;
}

export interface SavedBook {
  entry: LibraryEntry;
  kept: boolean;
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
  return all.filter((entry) => entry.removedAt === undefined).sort((a, b) => b.openedAt - a.openedAt);
}

export const getEntry = (id: string) => get<LibraryEntry>(id, entries);

export async function loadFile(id: string): Promise<Blob | undefined> {
  if ((await getEntry(id))?.removedAt !== undefined) return undefined;
  return get<Blob>(id, files);
}

const missing = () => undefined;

const hasFile = async (id: string) => (await get<Blob>(id, files)) !== undefined;

export async function saveBook(
  file: Blob,
  name: string,
  book: Book,
  cover?: string,
  sourceUrl?: string,
): Promise<SavedBook> {
  const id = entryId(name, file.size);
  await restoreBook(id).catch(missing);
  const existing = await getEntry(id).catch(missing);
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
  let added = false;
  try {
    if (!(await hasFile(id))) {
      await set(id, file, files);
      added = true;
    }
    await set(id, entry, entries);
  } catch {
    if (added && !existing) await del(id, files).catch(missing);
    const onShelf = existing !== undefined && existing.removedAt === undefined;
    return { entry, kept: onShelf && (await hasFile(id).catch(() => false)) };
  }
  void navigator.storage?.persist?.().catch(() => false);
  return { entry, kept: true };
}

export async function saveProgress(id: string, location: Location, fraction: number) {
  const entry = await getEntry(id);
  if (entry) await set(id, { ...entry, location, fraction, openedAt: Date.now() }, entries);
}

const changeEntry = (id: string, change: (entry: LibraryEntry) => LibraryEntry | null) =>
  entries("readwrite", (store) => {
    const request = store.get(id) as IDBRequest<LibraryEntry | undefined>;
    request.onsuccess = () => {
      if (!request.result) return;
      const next = change(request.result);
      if (next) store.put(next, id);
      else store.delete(id);
    };
    return promisifyRequest(store.transaction);
  });

export const markRemoved = (id: string, removedAt: number) =>
  changeEntry(id, (entry) => ({ ...entry, removedAt }));

export const restoreBook = (id: string) => changeEntry(id, ({ removedAt: _, ...entry }) => entry);

export async function deleteBook(id: string) {
  await del(id, files);
  await del(id, entries);
}

export async function purgeRemoved(id: string, removedAt: number) {
  if ((await getEntry(id))?.removedAt !== removedAt) return;
  await del(id, files);
  await changeEntry(id, (entry) => (entry.removedAt === removedAt ? null : entry));
}

export async function purgeExpired(now: number) {
  for (const { id, removedAt } of await values<LibraryEntry>(entries))
    if (removedAt !== undefined && isExpired(removedAt, now)) await purgeRemoved(id, removedAt);
}
