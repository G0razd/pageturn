import { createExtractorFromData } from "node-unrar-js";
import wasmUrl from "node-unrar-js/esm/js/unrar.wasm?url&no-inline";
import { openArchive } from "./archive.ts";
import { assetUrl } from "./assets.ts";
import type { ArchiveEntries, AskPassword, Book } from "./types.ts";

export async function openRar(file: Blob, name: string, askPassword?: AskPassword): Promise<Book> {
  const [wasmBinary, data] = await Promise.all([
    fetch(assetUrl("unrarWasm") ?? wasmUrl).then((response) => response.arrayBuffer()),
    file.arrayBuffer(),
  ]);
  const extractor = await createExtractorFromData({ wasmBinary, data });
  const entries: ArchiveEntries = new Map();
  for (const entry of extractor.extract().files) {
    if (entry.fileHeader.flags.directory || !entry.extraction) continue;
    entries.set(entry.fileHeader.name.replaceAll("\\", "/"), entry.extraction);
  }
  return openArchive(entries, name, askPassword);
}
