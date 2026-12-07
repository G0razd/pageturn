import { t } from "../i18n/translate.ts";

export const lookupStrings = {
  get define() {
    return t("lookup.define");
  },
  get explain() {
    return t("lookup.explain");
  },
  get copy() {
    return t("lookup.copy");
  },
  get barLabel() {
    return t("lookup.barLabel");
  },
  get defineLabel() {
    return t("lookup.defineLabel");
  },
  get explainLabel() {
    return t("lookup.explainLabel");
  },
  get copyLabel() {
    return t("lookup.copyLabel");
  },
  get close() {
    return t("lookup.close");
  },
  get languageLabel() {
    return t("lookup.languageLabel");
  },
  get loading() {
    return t("lookup.loading");
  },
  get offline() {
    return t("lookup.offline");
  },
  get offlineHint() {
    return t("lookup.offlineHint");
  },
  get error() {
    return t("lookup.error");
  },
  get retry() {
    return t("lookup.retry");
  },
  get readOnWikipedia() {
    return t("lookup.readOnWikipedia");
  },
  get sourceLabel() {
    return t("lookup.sourceLabel");
  },
  noDefinition: (text: string) => t("lookup.noDefinition", { text }),
  noExplanation: (text: string) => t("lookup.noExplanation", { text }),
  cardLabel: (kind: "define" | "explain", text: string) =>
    t(kind === "define" ? "lookup.cardDefinition" : "lookup.cardExplanation", { text }),
  languageNames: {
    en: "English",
    cs: "Čeština",
    sk: "Slovenčina",
    de: "Deutsch",
    fr: "Français",
    es: "Español",
    it: "Italiano",
    pt: "Português",
    pl: "Polski",
    nl: "Nederlands",
    ru: "Русский",
    uk: "Українська",
    ja: "日本語",
    zh: "中文",
    ko: "한국어",
    ar: "العربية",
    hi: "हिन्दी",
    el: "Ελληνικά",
    he: "עברית",
  },
};
