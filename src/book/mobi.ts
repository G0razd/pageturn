import { unzlibSync } from "fflate";
import { MOBI } from "foliate-js/mobi.js";
import { reflowBook } from "./foliate.ts";
import { singleBreaks } from "./mobiBreaks.ts";
import { isProtectedMobi, protectedBook } from "./protection.ts";
import type { ReflowBook } from "./types.ts";

export class Mobi extends MOBI {
  override decode(bytes: AllowSharedBufferSource) {
    const markup = super.decode(bytes);
    return this.headers.mobi.version < 8 ? singleBreaks(markup) : markup;
  }
}

export async function openMobi(file: Blob, format: "mobi" | "azw3"): Promise<ReflowBook> {
  if (await isProtectedMobi(file)) throw protectedBook();
  return reflowBook(await new Mobi({ unzlib: unzlibSync }).open(file), format);
}
