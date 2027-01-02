import { EPUB } from "foliate-js/epub.js";
import { showEpubPictures } from "./epubPictures.ts";
import { reflowBook } from "./foliate.ts";
import { defineGroupBy } from "./groupBy.ts";
import { plainMathTags } from "./mathPrefixes.ts";
import { protectedBook, protectedFiles } from "./protection.ts";
import { plainSvgLinks, xlinkSvgPictures } from "./svgLinks.ts";
import type { ReflowBook } from "./types.ts";
import { unzipFile } from "./zip.ts";

defineGroupBy(Object, Map);

const STYLESHEET = /\.css$/i;

function decoded(name: string, decode: (name: string) => string): string {
  try {
    return decode(name);
  } catch {
    return name;
  }
}

export async function openEpub(file: Blob): Promise<ReflowBook> {
  const entries = await unzipFile(file);
  const entry = (name: string) =>
    entries[name] ?? entries[decoded(name, decodeURI)] ?? entries[decoded(name, decodeURIComponent)];
  const decoder = new TextDecoder();
  const book = await new EPUB({
    loadText: (name) => {
      const bytes = entry(name);
      return bytes ? plainMathTags(xlinkSvgPictures(plainSvgLinks(decoder.decode(bytes)))) : null;
    },
    loadBlob: (name) => {
      if (STYLESHEET.test(name)) return new Blob([], { type: "text/css" });
      const bytes = entry(name);
      return bytes ? new Blob([bytes]) : null;
    },
    getSize: (name) => entry(name)?.length ?? 0,
  }).init();
  const encryption = entry("META-INF/encryption.xml");
  const locked = new Set(encryption && protectedFiles(decoder.decode(encryption)).map(entry));
  const chapters = book.sections.map(({ id }) => entry(String(id)));
  if (chapters.some((chapter) => chapter && locked.has(chapter))) throw protectedBook();
  const { resources } = book;
  resources.spine = resources.spine.filter(({ idref }) => resources.getItemByID(idref));
  for (const section of book.sections)
    if (!entry(String(section.id))?.length) section.load = async () => null;
  return reflowBook(book, "epub", showEpubPictures);
}
