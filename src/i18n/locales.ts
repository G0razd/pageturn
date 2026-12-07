export const LOCALES = [
  { code: "en", name: "English", dir: "ltr" },
  { code: "cs", name: "Čeština", dir: "ltr" },
  { code: "sk", name: "Slovenčina", dir: "ltr" },
  { code: "de", name: "Deutsch", dir: "ltr" },
  { code: "fr", name: "Français", dir: "ltr" },
  { code: "es", name: "Español", dir: "ltr" },
  { code: "it", name: "Italiano", dir: "ltr" },
  { code: "pt", name: "Português", dir: "ltr" },
  { code: "pl", name: "Polski", dir: "ltr" },
  { code: "nl", name: "Nederlands", dir: "ltr" },
  { code: "uk", name: "Українська", dir: "ltr" },
  { code: "ru", name: "Русский", dir: "ltr" },
  { code: "tr", name: "Türkçe", dir: "ltr" },
  { code: "ar", name: "العربية", dir: "rtl" },
  { code: "hi", name: "हिन्दी", dir: "ltr" },
  { code: "ja", name: "日本語", dir: "ltr" },
  { code: "ko", name: "한국어", dir: "ltr" },
  { code: "zh", name: "简体中文", dir: "ltr" },
  { code: "id", name: "Bahasa Indonesia", dir: "ltr" },
] as const;

export type Locale = (typeof LOCALES)[number]["code"];

export const DEFAULT_LOCALE: Locale = "en";

const LEGACY_CODES: Record<string, Locale> = { in: "id" };

const asLocale = (code: string): Locale | null => {
  const base = code.toLowerCase().split(/[-_]/)[0] ?? "";
  return LOCALES.find((locale) => locale.code === base)?.code ?? LEGACY_CODES[base] ?? null;
};

export function detectLocale(navigatorLanguages: readonly string[], stored: string | null): Locale {
  const storedLocale = LOCALES.find((locale) => locale.code === stored)?.code;
  if (storedLocale) return storedLocale;
  for (const language of navigatorLanguages) {
    const locale = asLocale(language);
    if (locale) return locale;
  }
  return DEFAULT_LOCALE;
}

export const directionOf = (locale: Locale) => LOCALES.find((item) => item.code === locale)?.dir ?? "ltr";
