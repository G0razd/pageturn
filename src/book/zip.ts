import { unzip, type Unzipped } from "fflate";
import { loadPart, lockedArchive } from "./bookError.ts";
import type { ArchiveEntries, AskPassword, Book } from "./types.ts";

const ENTRY_HEADER = [0x50, 0x4b, 0x03, 0x04];
const FLAGS_OFFSET = 6;
const ENCRYPTED_FLAG = 1;

function hasLockedEntry(data: Uint8Array): boolean {
  for (let at = data.indexOf(ENTRY_HEADER[0]!); at >= 0; at = data.indexOf(ENTRY_HEADER[0]!, at + 1))
    if (ENTRY_HEADER.every((byte, index) => data[at + index] === byte))
      if (data[at + FLAGS_OFFSET]! & ENCRYPTED_FLAG) return true;
  return false;
}

export async function unzipFile(file: Blob): Promise<Unzipped> {
  const data = new Uint8Array(await file.arrayBuffer());
  return new Promise<Unzipped>((resolve, reject) =>
    unzip(data, (error, entries) => {
      if (!error) resolve(entries);
      else reject(hasLockedEntry(data) ? lockedArchive(error) : error);
    }),
  );
}

export async function unzipEntries(file: Blob): Promise<ArchiveEntries> {
  const entries = await unzipFile(file);
  return new Map(Object.entries(entries).filter(([name]) => !name.endsWith("/")));
}

export async function openZip(file: Blob, name: string, askPassword?: AskPassword): Promise<Book> {
  const { openArchive } = await loadPart(import("./archive.ts"));
  return openArchive(await unzipEntries(file), name, askPassword);
}
