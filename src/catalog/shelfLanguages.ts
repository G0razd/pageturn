import { LOCALES, type Locale } from "../i18n/locales.ts";
import type { MessageKey } from "../i18n/messages/en.ts";

const LANGUAGES_KEY = "pageturn-free-books-languages";

const asLocale = (code: unknown) => LOCALES.find((locale) => locale.code === code)?.code;

export function parseLanguages(raw: string | null, available: readonly Locale[]): Locale[] | null {
  if (!raw) return null;
  try {
    const stored: unknown = JSON.parse(raw);
    if (!Array.isArray(stored)) return null;
    const known = stored.map(asLocale).filter((code) => code !== undefined && available.includes(code));
    return known.length > 0 ? [...new Set(known as Locale[])] : null;
  } catch {
    return null;
  }
}

export function shownLanguages(
  saved: readonly Locale[] | null,
  locale: Locale,
  fallback: Locale,
): readonly Locale[] {
  if (!saved) return [fallback];
  return saved.includes(locale) ? [locale, ...saved.filter((code) => code !== locale)] : saved;
}

export const addLanguage = (shown: readonly Locale[], code: Locale): readonly Locale[] =>
  shown.includes(code) ? shown : [...shown, code];

export const removeLanguage = (shown: readonly Locale[], code: Locale): readonly Locale[] =>
  shown.length > 1 ? shown.filter((item) => item !== code) : shown;

export const choiceToSave = (shown: readonly Locale[], fallback: Locale): readonly Locale[] | null =>
  shown.length === 1 && shown[0] === fallback ? null : shown;

export function shelfTitleKey(shown: readonly Locale[], locale: Locale): MessageKey {
  if (shown.length !== 1) return "catalog.titleAll";
  if (shown[0] === locale) return "catalog.title";
  return shown[0] === "en" ? "catalog.titleEnglish" : "catalog.titleAll";
}

export function loadLanguages(available: readonly Locale[]) {
  try {
    return parseLanguages(localStorage.getItem(LANGUAGES_KEY), available);
  } catch {
    return null;
  }
}

export function saveLanguages(choice: readonly Locale[] | null) {
  try {
    if (choice) localStorage.setItem(LANGUAGES_KEY, JSON.stringify(choice));
    else localStorage.removeItem(LANGUAGES_KEY);
  } catch {
    return;
  }
}
