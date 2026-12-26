import { createExtractorFromData, UnrarError } from "node-unrar-js";
import wasmUrl from "node-unrar-js/esm/js/unrar.wasm?url&no-inline";
import { openArchive } from "./archive.ts";
import { assetUrl } from "./assets.ts";
import { loadPart, lockedArchive } from "./bookError.ts";
import type { ArchiveEntries, AskPassword, Book } from "./types.ts";

const isLocked = (failure: unknown) =>
  failure instanceof UnrarError &&
  (failure.reason === "ERAR_MISSING_PASSWORD" || failure.reason === "ERAR_BAD_PASSWORD");

export async function openRar(file: Blob, name: string, askPassword?: AskPassword): Promise<Book> {
  const [wasmBinary, data] = await Promise.all([
    loadPart(fetch(assetUrl("unrarWasm") ?? wasmUrl).then((response) => response.arrayBuffer())),
    file.arrayBuffer(),
  ]);
  const entries = await extractEntries(wasmBinary, data).catch((failure: unknown) => {
    throw isLocked(failure) ? lockedArchive(failure) : failure;
  });
  return openArchive(entries, name, askPassword);
}

async function extractEntries(wasmBinary: ArrayBuffer, data: ArrayBuffer): Promise<ArchiveEntries> {
  const extractor = await createExtractorFromData({ wasmBinary, data });
  const entries: ArchiveEntries = new Map();
  for (const entry of extractor.extract().files) {
    if (entry.fileHeader.flags.directory || !entry.extraction) continue;
    entries.set(entry.fileHeader.name.replaceAll("\\", "/"), entry.extraction);
  }
  return entries;
}
