import type { FetchedBook } from "./fetchBook.ts";

export async function freshOrStored(
  download: () => Promise<FetchedBook>,
  stored: () => Promise<FetchedBook | undefined>,
  signal: AbortSignal,
): Promise<FetchedBook> {
  try {
    return await download();
  } catch (failure) {
    const copy = signal.aborted ? undefined : await stored().catch(() => undefined);
    if (!copy) throw failure;
    return copy;
  }
}
