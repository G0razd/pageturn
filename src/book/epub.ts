import { EPUB } from "foliate-js/epub.js";
import { reflowBook } from "./foliate.ts";
import { defineGroupBy } from "./groupBy.ts";
import { plainSvgLinks } from "./svgLinks.ts";
import type { ReflowBook } from "./types.ts";
import { unzipFile } from "./zip.ts";

defineGroupBy(Object, Map);

export async function openEpub(file: Blob): Promise<ReflowBook> {
  const entries = await unzipFile(file);
  const entry = (name: string) => entries[name] ?? entries[decodeURI(name)];
  const decoder = new TextDecoder();
  const book = await new EPUB({
    loadText: (name) => {
      const bytes = entry(name);
      return bytes ? plainSvgLinks(decoder.decode(bytes)) : null;
    },
    loadBlob: (name) => {
      const bytes = entry(name);
      return bytes ? new Blob([bytes]) : null;
    },
    getSize: (name) => entry(name)?.length ?? 0,
  }).init();
  return reflowBook(book, "epub");
}
