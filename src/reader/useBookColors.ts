import { useLayoutEffect, useMemo, useState, type RefObject } from "react";
import type { Book } from "../book/types.ts";
import { publisherColorsCss, themeColorsCss, unitScope, unreadableUnits } from "./bookColors.ts";
import { useDebounced } from "./useDebounced.ts";
import type { ReaderSettings } from "./settings.ts";

const COLORS_SETTLE_MS = 200;

export function useBookColors(
  book: Book,
  { bookColors, theme, ownColors }: Pick<ReaderSettings, "bookColors" | "theme" | "ownColors">,
  textVersion: string,
  reader: RefObject<HTMLElement | null>,
): string {
  const settledColors = useDebounced(theme === "own" ? JSON.stringify(ownColors) : "", COLORS_SETTLE_MS);
  const [unreadable, setUnreadable] = useState<number[]>([]);

  useLayoutEffect(() => {
    if (book.kind === "reflow" && bookColors === "auto" && reader.current)
      setUnreadable(unreadableUnits(book.chapters, reader.current));
  }, [book, bookColors, theme, settledColors, textVersion, reader]);

  return useMemo(() => {
    if (book.kind !== "reflow") return "";
    if (bookColors === "publisher") return publisherColorsCss(book);
    if (bookColors === "theme") return themeColorsCss(".book-content");
    return unreadable.length ? themeColorsCss(unitScope(unreadable)) : "";
  }, [book, bookColors, unreadable]);
}
