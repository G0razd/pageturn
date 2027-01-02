import { useEffect, useState } from "react";
import type { PagedBook } from "../book/types.ts";

const A4_ASPECT = 210 / 297;

export const firstPageAspect = async (book: Pick<PagedBook, "pageAspect">): Promise<number> => {
  try {
    return await book.pageAspect(0);
  } catch {
    return A4_ASPECT;
  }
};

export async function readAspects(
  book: Pick<PagedBook, "pageCount" | "pageAspect" | "complete">,
  isCancelled: () => boolean,
  onAspects: (aspects: number[]) => void,
): Promise<void> {
  const first = await firstPageAspect(book);
  if (isCancelled()) return;
  onAspects(Array.from({ length: book.pageCount }, () => first));
  await book.complete;
  const aspects = [first];
  for (let index = 1; index < book.pageCount; index++) {
    const aspect = await Promise.resolve(book.pageAspect(index)).catch(() => first);
    if (isCancelled()) return;
    aspects.push(aspect > 0 && Number.isFinite(aspect) ? aspect : first);
  }
  if (aspects.some((aspect) => aspect !== first)) onAspects(aspects);
}

export function usePageAspects(book: PagedBook): number[] | null {
  const [aspects, setAspects] = useState<number[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    void readAspects(book, () => cancelled, setAspects);
    return () => {
      cancelled = true;
    };
  }, [book]);
  return aspects;
}
