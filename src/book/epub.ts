import { unzip, type Unzipped } from "fflate";
import { EPUB } from "foliate-js/epub.js";
import { reflowBook } from "./foliate.ts";
import type { ReflowBook } from "./types.ts";

const unzipFile = async (file: Blob) => {
  const data = new Uint8Array(await file.arrayBuffer());
  return new Promise<Unzipped>((resolve, reject) =>
    unzip(data, (error, entries) => (error ? reject(error) : resolve(entries))),
  );
};

export async function openEpub(file: Blob): Promise<ReflowBook> {
  const entries = await unzipFile(file);
  const entry = (name: string) => entries[name] ?? entries[decodeURI(name)];
  const decoder = new TextDecoder();
  const book = await new EPUB({
    loadText: (name) => {
      const bytes = entry(name);
      return bytes ? decoder.decode(bytes) : null;
    },
    loadBlob: (name) => {
      const bytes = entry(name);
      return bytes ? new Blob([bytes]) : null;
    },
    getSize: (name) => entry(name)?.length ?? 0,
  }).init();
  return reflowBook(book, "epub");
}
