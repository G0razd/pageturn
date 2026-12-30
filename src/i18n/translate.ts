import { DEFAULT_LOCALE, type Locale } from "./locales.ts";
import { messagesOf } from "./messages/index.ts";
import type { MessageKey, PluralForms } from "./messages/en.ts";

export type MessageParams = Record<string, string | number>;

const intlTag = (locale: Locale) => (locale === "ar" ? "ar-u-nu-latn" : locale === "pt" ? "pt-BR" : locale);

const pluralRules = new Map<Locale, Intl.PluralRules>();
const numberFormats = new Map<Locale, Intl.NumberFormat>();

function rulesFor(locale: Locale) {
  let rules = pluralRules.get(locale);
  if (!rules) pluralRules.set(locale, (rules = new Intl.PluralRules(intlTag(locale))));
  return rules;
}

function numbersFor(locale: Locale) {
  let format = numberFormats.get(locale);
  if (!format) numberFormats.set(locale, (format = new Intl.NumberFormat(intlTag(locale))));
  return format;
}

export function formatMessage(
  locale: Locale,
  entry: string | PluralForms,
  params: MessageParams = {},
): string {
  const template =
    typeof entry === "string" ? entry : (entry[rulesFor(locale).select(Number(params.count))] ?? entry.other);
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = params[name];
    if (value === undefined) return placeholder;
    return typeof value === "number" ? numbersFor(locale).format(value) : value;
  });
}

export const translateFor = (locale: Locale, key: MessageKey, params?: MessageParams): string =>
  formatMessage(locale, messagesOf(locale)[key], params);

let activeLocale: Locale = DEFAULT_LOCALE;

export const setActiveLocale = (locale: Locale) => {
  activeLocale = locale;
};

export const t = (key: MessageKey, params?: MessageParams) => translateFor(activeLocale, key, params);

export const formatPercent = (fraction: number) =>
  new Intl.NumberFormat(intlTag(activeLocale), { style: "percent", maximumFractionDigits: 0 }).format(
    fraction,
  );

export const formatDecimal = (value: number) =>
  new Intl.NumberFormat(intlTag(activeLocale), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(
    value,
  );

export const formatMoment = (time: number) =>
  new Intl.DateTimeFormat(intlTag(activeLocale), { dateStyle: "medium", timeStyle: "short" }).format(time);
