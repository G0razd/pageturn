import { LOCALES } from "../i18n/locales.ts";
import { normalizeLanguage } from "../lookup/language.ts";

const NAMED_LANGUAGES = (
  "en cs sk de fr es it pt pl nl uk ru tr ar hi ja ko zh id el he hu ro bg hr sr sl bs mk sq da sv nb nn no fi is " +
  "et lv lt be ga cy eu ca gl la eo mt lb fa ur bn ta te mr gu pa th vi ms ka hy az kk mn sw af yi"
).split(" ");

const ACCENTS = /\p{Mn}/gu;

const plain = (name: string) => name.trim().toLowerCase().normalize("NFD").replace(ACCENTS, "");

let namedCodes: Map<string, string> | undefined;

function codesByName(): Map<string, string> {
  if (namedCodes) return namedCodes;
  namedCodes = new Map(LOCALES.map(({ code, name }) => [plain(name), code]));
  const addNames = (locale: string, codes: readonly string[]) => {
    const names = new Intl.DisplayNames([locale], { type: "language", fallback: "none" });
    for (const code of codes) {
      const name = names.of(code);
      if (name) namedCodes!.set(plain(name), code);
    }
  };
  for (const code of NAMED_LANGUAGES) addNames(code, [code]);
  for (const { code } of LOCALES) addNames(code, NAMED_LANGUAGES);
  return namedCodes;
}

function canonicalCode(primary: string): string {
  try {
    return new Intl.Locale(primary).language ?? "";
  } catch {
    return primary;
  }
}

export function languageCode(written: string | undefined): string {
  const text = written?.trim().toLowerCase() ?? "";
  if (!text) return "";
  const primary = text.split(/[-_]/)[0]!;
  if (/^[a-z]{2,3}$/.test(primary)) return normalizeLanguage(primary) ?? canonicalCode(primary);
  return codesByName().get(plain(text)) ?? text;
}

export function sameLanguage(ruleLanguage: string, bookLanguage: string | undefined): boolean {
  const rule = languageCode(ruleLanguage);
  const book = languageCode(bookLanguage);
  return !rule || !book || rule === book;
}
