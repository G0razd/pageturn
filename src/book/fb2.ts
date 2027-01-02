import { t } from "../i18n/translate.ts";
import { makeFB2 } from "foliate-js/fb2.js";
import { BookError } from "./bookError.ts";
import { joinVerses, prepareFb2 } from "./fb2Poems.ts";
import { hasOwnCover, putPictures, takePictures } from "./fb2Pictures.ts";
import { decodeFb2, parseFb2 } from "./fb2Xml.ts";
import { reflowBook } from "./foliate.ts";
import type { ReflowBook } from "./types.ts";
import { unzipFile } from "./zip.ts";

const isExternal = (uri: string) => /^(?!blob)\w+:/i.test(uri);

async function readFb2(file: Blob) {
  const { xml, doc } = parseFb2(decodeFb2(new Uint8Array(await file.arrayBuffer())));
  const pictures = takePictures(doc);
  const changed = prepareFb2(doc) || pictures.length > 0;
  const ready = changed ? new XMLSerializer().serializeToString(doc.documentElement) : xml;
  return { book: await makeFB2(new Blob([ready])), pictures, ownCover: hasOwnCover(doc) };
}

export async function openFb2(file: Blob): Promise<ReflowBook> {
  const { book, pictures, ownCover } = await readFb2(file);
  const getCover = book.getCover;
  book.getCover = async () => (ownCover ? getCover() : null);
  book.isExternal = isExternal;
  for (const section of book.sections) {
    section.linear = undefined;
    section.resolveHref = (href) => href;
  }
  return reflowBook(book, "fb2", (doc) => {
    joinVerses(doc);
    putPictures(doc, pictures);
  });
}

export async function openFbz(file: Blob): Promise<ReflowBook> {
  const entries = await unzipFile(file);
  const name = Object.keys(entries).find((entry) => /\.fb2$/i.test(entry));
  if (!name) throw new BookError(t("error.noFb2"));
  return openFb2(new Blob([entries[name]!]));
}
