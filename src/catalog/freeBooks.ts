import { DEFAULT_LOCALE, LOCALES, type Locale } from "../i18n/locales.ts";

export interface FreeBook {
  id: string;
  source: string;
  title: string;
  author: string;
  language: Locale;
  url: string;
  cover: string;
  year?: number;
  subjects?: string[];
}

const MIN_SHELF = 4;

const files = import.meta.glob<{ books: FreeBook[] }>(["./books/*.json", "!./books/schema.json"], {
  eager: true,
  import: "default",
});

const localeOfPath = (path: string) =>
  LOCALES.find((locale) => path.endsWith(`/${locale.code}.json`))?.code ?? null;

const FREE_BOOKS: Partial<Record<Locale, readonly FreeBook[]>> = Object.fromEntries(
  Object.entries(files).flatMap(([path, file]) => {
    const locale = localeOfPath(path);
    return locale ? [[locale, file.books]] : [];
  }),
);

export const CATALOG_LANGUAGES: readonly Locale[] = LOCALES.map((locale) => locale.code).filter(
  (code) => (FREE_BOOKS[code]?.length ?? 0) > 0,
);

export const booksIn = (language: Locale): readonly FreeBook[] => FREE_BOOKS[language] ?? [];

export function freeBooksFor(locale: Locale): { language: Locale; books: readonly FreeBook[] } {
  const own = booksIn(locale);
  if (own.length >= MIN_SHELF) return { language: locale, books: own };
  return { language: DEFAULT_LOCALE, books: booksIn(DEFAULT_LOCALE) };
}

const HIDDEN_KEY = "pageturn-free-books-hidden";

export function loadCatalogHidden() {
  try {
    return localStorage.getItem(HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveCatalogHidden(hidden: boolean) {
  try {
    if (hidden) localStorage.setItem(HIDDEN_KEY, "1");
    else localStorage.removeItem(HIDDEN_KEY);
  } catch {
    return;
  }
}
