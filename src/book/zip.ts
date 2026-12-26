import { unzip, type Unzipped } from "fflate";
import type { ArchiveEntries, AskPassword, Book } from "./types.ts";

export async function unzipFile(file: Blob): Promise<Unzipped> {
  const data = new Uint8Array(await file.arrayBuffer());
  return new Promise<Unzipped>((resolve, reject) =>
    unzip(data, (error, entries) => (error ? reject(error) : resolve(entries))),
  );
}

export async function unzipEntries(file: Blob): Promise<ArchiveEntries> {
  const entries = await unzipFile(file);
  return new Map(Object.entries(entries).filter(([name]) => !name.endsWith("/")));
}

export async function openZip(file: Blob, name: string, askPassword?: AskPassword): Promise<Book> {
  const { openArchive } = await import("./archive.ts");
  return openArchive(await unzipEntries(file), name, askPassword);
}
