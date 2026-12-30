import { createStore, del, get, promisifyRequest, set, values } from "idb-keyval";
import type { Book, Location } from "../book/types.ts";
import { entryId, plainEntryId } from "./entryId.ts";
import type { ReadPlace } from "./placeInBook.ts";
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
  units?: number;
  placedAt?: number;
  sourceUrl?: string;
  removedAt?: number;
}

export interface SavedBook {
  entry: LibraryEntry;
  kept: boolean;
}

const entries = createStore("pageturn-library", "entries");
const files = createStore("pageturn-files", "files");

export const allEntries = () => values<LibraryEntry>(entries);

export async function listBooks(): Promise<LibraryEntry[]> {
  const all = await allEntries();
  return all.filter((entry) => entry.removedAt === undefined).sort((a, b) => b.openedAt - a.openedAt);
}

export const getEntry = (id: string) => get<LibraryEntry>(id, entries);

async function savedId(name: string, size: number) {
  const id = entryId(name, size);
  const plain = plainEntryId(name, size);
  if (id === plain || (await getEntry(id))) return id;
  const earlier = await getEntry(plain);
  return earlier && entryId(earlier.name, earlier.size) === id ? plain : id;
}

export async function loadFile(id: string): Promise<Blob | undefined> {
  if ((await getEntry(id))?.removedAt !== undefined) return undefined;
  return get<Blob>(id, files);
}

export const isSamePlace = (a: Location | undefined, b: Location | undefined) =>
  a?.unit === b?.unit && a?.progress === b?.progress;

export const placedAtOf = ({ location, fraction, placedAt, openedAt }: LibraryEntry) =>
  location ? (placedAt ?? (fraction ? openedAt : 0)) : 0;

function mergeEntries(mine: LibraryEntry, brought: LibraryEntry): LibraryEntry {
  const newer = mine.openedAt >= brought.openedAt ? mine : brought;
  const placed = placedAtOf(mine) >= placedAtOf(brought) ? mine : brought;
  return {
    ...newer,
    cover: newer.cover ?? mine.cover ?? brought.cover,
    location: placed.location,
    fraction: placed.fraction,
    placedAt: placedAtOf(placed),
    units: placed.units,
  };
}

const missing = () => undefined;

const COMPARED_BYTES = 1 << 20;

async function sameBytes(a: Blob, b: Blob) {
  if (a.size !== b.size) return false;
  for (let from = 0; from < a.size; from += COMPARED_BYTES) {
    const parts = [a, b].map((blob) => blob.slice(from, from + COMPARED_BYTES).arrayBuffer());
    const [left, right] = (await Promise.all(parts)).map((part) => new Uint8Array(part));
    if (left!.some((byte, index) => byte !== right![index])) return false;
  }
  return true;
}

async function holdsFile(id: string, file: Blob) {
  try {
    const stored = await get<Blob>(id, files);
    return stored !== undefined && (await sameBytes(stored, file));
  } catch {
    return false;
  }
}

const isOffShelf = (id: string) =>
  getEntry(id).then(
    (entry) => entry === undefined,
    () => false,
  );

export async function saveBook(
  file: Blob,
  name: string,
  book: Book,
  cover?: string,
  sourceUrl?: string,
): Promise<SavedBook> {
  const id = await savedId(name, file.size).catch(() => entryId(name, file.size));
  const now = Date.now();
  const entryAfter = (existing?: LibraryEntry): LibraryEntry => ({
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
    units: existing?.units,
    placedAt: existing && placedAtOf(existing),
    sourceUrl: sourceUrl ?? existing?.sourceUrl,
  });
  await restoreBook(id).catch(missing);
  let existing: LibraryEntry | undefined;
  try {
    existing = await getEntry(id);
  } catch {
    return { entry: entryAfter(), kept: false };
  }
  const entry = entryAfter(existing);
  let added = false;
  try {
    if (!(await holdsFile(id, file))) {
      await set(id, file, files);
      added = true;
    }
    await set(id, entry, entries);
  } catch {
    if (added && (await isOffShelf(id))) await del(id, files).catch(missing);
    const onShelf = existing !== undefined && existing.removedAt === undefined;
    return { entry, kept: onShelf && (await holdsFile(id, file)) };
  }
  void navigator.storage?.persist?.().catch(() => false);
  return { entry, kept: true };
}

export async function bringBook(brought: LibraryEntry, file: Blob): Promise<boolean> {
  let id = brought.id;
  let added = false;
  try {
    id = await savedId(brought.name, file.size);
    await restoreBook(id);
    const existing = await getEntry(id);
    const stored = await get<Blob>(id, files);
    if (stored && !(await sameBytes(stored, file))) return false;
    if (!stored) {
      await set(id, file, files);
      added = true;
      if (!(await holdsFile(id, file))) throw new Error("The stored file differs");
    }
    await set(id, existing ? mergeEntries(existing, { ...brought, id }) : { ...brought, id }, entries);
  } catch {
    if (added && (await isOffShelf(id))) await del(id, files).catch(missing);
    return false;
  }
  void navigator.storage?.persist?.().catch(() => false);
  return true;
}

export const changeEntry = (id: string, change: (entry: LibraryEntry) => LibraryEntry | null) =>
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

export async function saveProgress(
  id: string,
  location: Location,
  fraction: number,
  known?: Location,
  units?: number,
  moved = true,
): Promise<ReadPlace | undefined> {
  let newer: ReadPlace | undefined;
  await changeEntry(id, (entry) => {
    const stored = entry.location;
    if (stored && !isSamePlace(stored, known) && !isSamePlace(stored, location)) {
      newer = entry;
      return entry;
    }
    const now = Date.now();
    return { ...entry, location, fraction, units, placedAt: moved ? now : placedAtOf(entry), openedAt: now };
  });
  return newer;
}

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
  for (const { id, removedAt } of await allEntries())
    if (removedAt !== undefined && isExpired(removedAt, now)) await purgeRemoved(id, removedAt);
}
