const UNDERSCORES = /_+/g;
const JOINERS = /[-+]+/g;
const DECIMAL_POINT_OR_DOTS = /(\d\.(?=\d))|\.+/g;
const SPACES = /\s+/g;
const FILE_SEPARATORS = /[-+.]/g;
const EXTENSION = /\.[A-Za-z0-9]{1,5}$/;

function looksLikeFileName(text: string): boolean {
  if (/\s/.test(text)) return false;
  return text.includes("_") || (text.match(FILE_SEPARATORS)?.length ?? 0) >= 2;
}

const dotsToSpaces = (text: string) =>
  text.replace(DECIMAL_POINT_OR_DOTS, (_, decimalPoint?: string) => decimalPoint ?? " ");

export function cleanTitle(text: string): string {
  const fileName = looksLikeFileName(text);
  let shown = text.replace(UNDERSCORES, " ");
  if (fileName) shown = dotsToSpaces(shown.replace(JOINERS, " "));
  return shown.replace(SPACES, " ").trim() || text;
}

export function cleanFileName(name: string): string {
  const extension = EXTENSION.exec(name)?.[0] ?? "";
  const stem = name.slice(0, name.length - extension.length);
  return stem ? `${cleanTitle(stem)}${extension}` : name;
}

export const shownTitle = (text: string, clean: boolean) => (clean ? cleanTitle(text) : text);

export function shownBook<Entry extends { title: string; author: string }>(
  entry: Entry,
  clean: boolean,
): Entry {
  return clean ? { ...entry, title: cleanTitle(entry.title), author: cleanTitle(entry.author) } : entry;
}
