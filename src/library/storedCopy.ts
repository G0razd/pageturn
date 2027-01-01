import { isSameAddress } from "../remote/allowedUrl.ts";
import type { FetchedBook } from "../remote/fetchBook.ts";
import { listBooks, loadFile } from "./store.ts";

export async function storedCopy(url: string): Promise<FetchedBook | undefined> {
  for (const { id, name, sourceUrl } of await listBooks()) {
    if (!sourceUrl || !isSameAddress(sourceUrl, url)) continue;
    const blob = await loadFile(id);
    if (blob) return { blob, name };
  }
  return undefined;
}
