import { unitCount, type Book, type Location } from "../book/types.ts";

export interface ReadPlace {
  location?: Location;
  fraction?: number;
  units?: number;
}

export function placeInBook(book: Book, { location, fraction, units }: ReadPlace): Location | undefined {
  if (!location || fraction === undefined || units === undefined) return location;
  if (book.kind === "paged" || units === unitCount(book)) return location;
  const lengths = book.chapters.map(({ text }) => text.length + 1);
  let left = fraction * lengths.reduce((sum, length) => sum + length, 0);
  for (const [unit, length] of lengths.entries()) {
    if (left < length) return { unit, progress: left / length };
    left -= length;
  }
  return { unit: Math.max(0, lengths.length - 1), progress: 1 };
}
