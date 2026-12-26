import { t } from "../i18n/translate.ts";
import { makeFB2 } from "foliate-js/fb2.js";
import type { FoliateBook } from "foliate-js/mobi.js";
import { BookError } from "./bookError.ts";
import { joinVerses, prepareFb2 } from "./fb2Poems.ts";
import { decodeFb2, parseFb2 } from "./fb2Xml.ts";
import { reflowBook } from "./foliate.ts";
import type { ReflowBook } from "./types.ts";
import { unzipFile } from "./zip.ts";

const XHTML = "application/xhtml+xml";

const isExternal = (uri: string) => /^(?!blob)\w+:/i.test(uri);

async function readFb2(file: Blob) {
  const { xml, doc } = parseFb2(decodeFb2(new Uint8Array(await file.arrayBuffer())));
  const { changed, verses } = prepareFb2(doc);
  const ready = changed ? new XMLSerializer().serializeToString(doc.documentElement) : xml;
  const book = await makeFB2(new Blob([ready]));
  if (verses) joinVersesOnLoad(book);
  return book;
}

function joinVersesOnLoad(book: FoliateBook) {
  const urls: string[] = [];
  for (const section of book.sections) {
    const load = section.load!;
    section.load = async () => {
      const markup = await (await fetch((await load())!)).text();
      const doc = new DOMParser().parseFromString(markup, XHTML);
      joinVerses(doc);
      const url = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(doc)], { type: XHTML }),
      );
      urls.push(url);
      return url;
    };
  }
  const destroy = book.destroy;
  book.destroy = () => {
    urls.forEach((url) => URL.revokeObjectURL(url));
    destroy();
  };
}

export async function openFb2(file: Blob): Promise<ReflowBook> {
  const book = await readFb2(file);
  const getCover = book.getCover;
  book.getCover = async () => getCover();
  book.isExternal = isExternal;
  for (const section of book.sections) {
    section.linear = undefined;
    section.resolveHref = (href) => href;
  }
  return reflowBook(book, "fb2");
}

export async function openFbz(file: Blob): Promise<ReflowBook> {
  const entries = await unzipFile(file);
  const name = Object.keys(entries).find((entry) => /\.fb2$/i.test(entry));
  if (!name) throw new BookError(t("error.noFb2"));
  return openFb2(new Blob([entries[name]!]));
}
