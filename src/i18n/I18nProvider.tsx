import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DEFAULT_LOCALE, detectLocale, directionOf, type Locale } from "./locales.ts";
import type { MessageKey } from "./messages/en.ts";
import { hasMessages, loadMessages } from "./messages/index.ts";
import { setActiveLocale, translateFor, type MessageParams } from "./translate.ts";

const STORAGE_KEY = "pageturn-locale";

export type Translate = (key: MessageKey, params?: MessageParams) => string;

interface I18n {
  locale: Locale;
  fixed: boolean;
  setLocale(locale: Locale): void;
  t: Translate;
}

const defaultTranslate: Translate = (key, params) => translateFor(DEFAULT_LOCALE, key, params);

const I18nContext = createContext<I18n>({
  locale: DEFAULT_LOCALE,
  fixed: false,
  setLocale: () => undefined,
  t: defaultTranslate,
});

function storedLocale() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function rememberLocale(locale: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    return;
  }
}

export function initialLocale() {
  if (typeof navigator === "undefined") return DEFAULT_LOCALE;
  return detectLocale(
    navigator.languages?.length ? navigator.languages : [navigator.language],
    storedLocale(),
  );
}

const readyLocale = () => {
  const locale = initialLocale();
  return hasMessages(locale) ? locale : DEFAULT_LOCALE;
};

export function I18nProvider({ locale: given, children }: { locale?: Locale; children: ReactNode }) {
  const [chosen, setLocaleState] = useState(readyLocale);
  const wanted = useRef<Locale>(chosen);
  const locale = given ?? chosen;
  const fixed = given !== undefined;
  setActiveLocale(locale);

  const switchTo = useCallback(async (next: Locale, remember: boolean) => {
    wanted.current = next;
    try {
      await loadMessages(next);
    } catch {
      return;
    }
    if (wanted.current !== next) return;
    if (remember) rememberLocale(next);
    setLocaleState(next);
  }, []);

  const setLocale = useCallback((next: Locale) => void switchTo(next, true), [switchTo]);

  useEffect(() => {
    if (!fixed) void switchTo(initialLocale(), false);
  }, [fixed, switchTo]);

  const value = useMemo<I18n>(
    () => ({ locale, fixed, setLocale, t: (key, params) => translateFor(locale, key, params) }),
    [locale, fixed, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useT = () => useContext(I18nContext).t;

export const useLocale = () => {
  const { locale, fixed, setLocale } = useContext(I18nContext);
  return { locale, fixed, setLocale };
};

export function useDocumentLocale() {
  const { locale } = useContext(I18nContext);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = directionOf(locale);
  }, [locale]);
}
