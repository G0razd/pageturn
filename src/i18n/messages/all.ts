import type { Locale } from "../locales.ts";
import { ar } from "./ar.ts";
import { cs } from "./cs.ts";
import { de } from "./de.ts";
import { en, type Messages } from "./en.ts";
import { es } from "./es.ts";
import { fr } from "./fr.ts";
import { hi } from "./hi.ts";
import { id } from "./id.ts";
import { it } from "./it.ts";
import { ja } from "./ja.ts";
import { ko } from "./ko.ts";
import { nl } from "./nl.ts";
import { pl } from "./pl.ts";
import { pt } from "./pt.ts";
import { ru } from "./ru.ts";
import { sk } from "./sk.ts";
import { tr } from "./tr.ts";
import { uk } from "./uk.ts";
import { zh } from "./zh.ts";

export const MESSAGES: Record<Locale, Messages> = {
  en,
  cs,
  sk,
  de,
  fr,
  es,
  it,
  pt,
  pl,
  nl,
  uk,
  ru,
  tr,
  ar,
  hi,
  ja,
  ko,
  zh,
  id,
};
