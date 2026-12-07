import { unzlibSync } from "fflate";
import { MOBI } from "foliate-js/mobi.js";
import { reflowBook } from "./foliate.ts";
import type { ReflowBook } from "./types.ts";

export async function openMobi(file: Blob, format: "mobi" | "azw3"): Promise<ReflowBook> {
  return reflowBook(await new MOBI({ unzlib: unzlibSync }).open(file), format);
}
