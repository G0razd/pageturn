import type { LibraryEntry } from "../library/store.ts";
import type { TextRuleSet } from "../textRules/rules.ts";

export const PACK_EXTENSION = ".pageturn";

const MAGIC = "PAGETURN-BOOKS-1";
const LENGTH_BYTES = 4;
const HEADER_BYTES = MAGIC.length + LENGTH_BYTES;
const MAX_MANIFEST_BYTES = 256 * 1024 * 1024;

interface PackManifest {
  books: { entry: LibraryEntry; size: number }[];
  missing: string[];
  settings: Record<string, string>;
  ruleSets: TextRuleSet[];
}

export interface PackContents {
  books: { entry: LibraryEntry; file: Blob }[];
  missing: string[];
  settings: Record<string, string>;
  ruleSets: TextRuleSet[];
}

export function writePack({ books, missing, settings, ruleSets }: PackContents): Blob {
  const manifest: PackManifest = {
    books: books.map(({ entry, file }) => ({ entry, size: file.size })),
    missing,
    settings,
    ruleSets,
  };
  const text = new TextEncoder().encode(JSON.stringify(manifest));
  const length = new DataView(new ArrayBuffer(LENGTH_BYTES));
  length.setUint32(0, text.byteLength);
  return new Blob([MAGIC, length.buffer, text, ...books.map(({ file }) => file)]);
}

export async function isPack(file: Blob) {
  return (await file.slice(0, MAGIC.length).text()) === MAGIC;
}

const isText = (value: unknown): value is string => typeof value === "string";

function readEntry(value: Partial<LibraryEntry> | null | undefined): LibraryEntry | null {
  if (!value) return null;
  const { id, name, title, author, format, size, addedAt, openedAt, cover, location, sourceUrl } = value;
  const { placedAt, fraction, units } = value;
  if (!isText(id) || !id || !isText(name) || !isText(title) || !isText(author) || !isText(format))
    return null;
  if (![size, addedAt, openedAt].every(Number.isFinite)) return null;
  const hasPlace = Number.isFinite(location?.unit) && Number.isFinite(location?.progress);
  return {
    id,
    name,
    title,
    author,
    format,
    size: size!,
    addedAt: addedAt!,
    openedAt: openedAt!,
    cover: isText(cover) ? cover : undefined,
    sourceUrl: isText(sourceUrl) ? sourceUrl : undefined,
    location: hasPlace ? location : undefined,
    fraction: hasPlace && Number.isFinite(fraction) ? fraction : undefined,
    units: hasPlace && Number.isFinite(units) ? units : undefined,
    placedAt: hasPlace && Number.isFinite(placedAt) ? placedAt : undefined,
  };
}

export async function readPack(file: Blob): Promise<PackContents> {
  if (!(await isPack(file)) || file.size < HEADER_BYTES) throw new Error("Not a Pageturn book pack");
  const length = new DataView(await file.slice(MAGIC.length, HEADER_BYTES).arrayBuffer()).getUint32(0);
  const start = HEADER_BYTES + length;
  if (length > MAX_MANIFEST_BYTES || start > file.size) throw new Error("The book pack is cut short");
  const manifest = JSON.parse(await file.slice(HEADER_BYTES, start).text()) as PackManifest;
  const books: PackContents["books"] = [];
  const missing = [...manifest.missing];
  let from = start;
  for (const { entry: given, size } of manifest.books) {
    if (!Number.isSafeInteger(size) || size < 0) throw new Error("The book pack is damaged");
    const to = from + size;
    const entry = readEntry(given);
    if (entry && to <= file.size) books.push({ entry, file: file.slice(from, to) });
    else missing.push(String(given?.title || given?.name || given?.id || "?"));
    from = to;
  }
  return { books, missing, settings: manifest.settings, ruleSets: manifest.ruleSets };
}
