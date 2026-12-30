import type { Locale } from "../locales.ts";
import { en, type Messages } from "./en.ts";

const LOADERS: Record<Exclude<Locale, "en">, () => Promise<Messages>> = {
  ar: () => import("./ar.ts").then((module) => module.ar),
  cs: () => import("./cs.ts").then((module) => module.cs),
  de: () => import("./de.ts").then((module) => module.de),
  es: () => import("./es.ts").then((module) => module.es),
  fr: () => import("./fr.ts").then((module) => module.fr),
  hi: () => import("./hi.ts").then((module) => module.hi),
  id: () => import("./id.ts").then((module) => module.id),
  it: () => import("./it.ts").then((module) => module.it),
  ja: () => import("./ja.ts").then((module) => module.ja),
  ko: () => import("./ko.ts").then((module) => module.ko),
  nl: () => import("./nl.ts").then((module) => module.nl),
  pl: () => import("./pl.ts").then((module) => module.pl),
  pt: () => import("./pt.ts").then((module) => module.pt),
  ru: () => import("./ru.ts").then((module) => module.ru),
  sk: () => import("./sk.ts").then((module) => module.sk),
  tr: () => import("./tr.ts").then((module) => module.tr),
  uk: () => import("./uk.ts").then((module) => module.uk),
  zh: () => import("./zh.ts").then((module) => module.zh),
};

const loaded: Partial<Record<Locale, Messages>> = { en };

export const hasMessages = (locale: Locale) => loaded[locale] !== undefined;

export const messagesOf = (locale: Locale): Messages => loaded[locale] ?? en;

export const registerMessages = (messages: Partial<Record<Locale, Messages>>) => {
  Object.assign(loaded, messages);
};

export async function loadMessages(locale: Locale): Promise<void> {
  if (locale === "en" || loaded[locale]) return;
  loaded[locale] = await LOADERS[locale]();
}
