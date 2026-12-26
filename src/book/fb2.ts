import { t } from "../i18n/translate.ts";
import { makeFB2 } from "foliate-js/fb2.js";
import { BookError } from "./bookError.ts";
import { reflowBook } from "./foliate.ts";
import type { ReflowBook } from "./types.ts";
import { unzipFile } from "./zip.ts";

const isExternal = (uri: string) => /^(?!blob)\w+:/i.test(uri);

export async function openFb2(file: Blob): Promise<ReflowBook> {
  const book = await makeFB2(file);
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
