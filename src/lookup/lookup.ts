import { parseFreeDictionary, parseWiktionary, type DefinitionEntry } from "./dictionary.ts";
import type { LookupLanguage } from "./language.ts";
import { lookupTerm } from "./selection.ts";
import { parseSearchTitle, parseSummary, type WikiSummary } from "./wikipedia.ts";

export type LookupKind = "define" | "explain";

export type LookupResult =
  { kind: "define"; entry: DefinitionEntry } | { kind: "explain"; summary: WikiSummary };

const API_USER_AGENT = "Pageturn (https://github.com/G0razd/pageturn)";
const cache = new Map<string, LookupResult | null>();

async function getJson(url: string, signal: AbortSignal, identify: boolean): Promise<unknown> {
  const response = await fetch(url, {
    signal,
    headers: identify ? { "Api-User-Agent": API_USER_AGENT } : undefined,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Lookup failed with status ${response.status}`);
  return response.json();
}

async function defineWithWiktionary(
  term: string,
  language: LookupLanguage,
  signal: AbortSignal,
): Promise<DefinitionEntry | null> {
  const forms = [...new Set([term, term.toLowerCase()])];
  for (const form of forms) {
    const json = await getJson(
      `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(form)}`,
      signal,
      true,
    );
    const entry = parseWiktionary(json, form, language);
    if (entry) return entry;
  }
  return null;
}

async function define(text: string, language: LookupLanguage, signal: AbortSignal) {
  const term = lookupTerm(text);
  if (!term) return null;
  if (language === "en" && !/\s/.test(term)) {
    const json = await getJson(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term.toLowerCase())}`,
      signal,
      false,
    );
    const entry = parseFreeDictionary(json, term);
    if (entry) return entry;
  }
  return defineWithWiktionary(term, language, signal);
}

async function summaryFor(title: string, language: string, signal: AbortSignal) {
  const json = await getJson(
    `https://${language}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    signal,
    true,
  );
  return parseSummary(json, language);
}

async function explainIn(text: string, language: string, signal: AbortSignal) {
  const direct = await summaryFor(text, language, signal);
  if (direct) return direct;
  const search = await getJson(
    `https://${language}.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(text)}&limit=1`,
    signal,
    true,
  );
  const title = parseSearchTitle(search);
  return title ? summaryFor(title, language, signal) : null;
}

async function explain(text: string, language: LookupLanguage, signal: AbortSignal) {
  const term = lookupTerm(text);
  if (!term) return null;
  const local = await explainIn(term, language, signal);
  if (local || language === "en") return local;
  return explainIn(term, "en", signal);
}

export async function lookup(
  kind: LookupKind,
  text: string,
  language: LookupLanguage,
  signal: AbortSignal,
): Promise<LookupResult | null> {
  const key = `${kind}|${language}|${text.toLowerCase()}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  const result: LookupResult | null =
    kind === "define"
      ? await define(text, language, signal).then((entry) => (entry ? { kind, entry } : null))
      : await explain(text, language, signal).then((summary) => (summary ? { kind, summary } : null));
  cache.set(key, result);
  return result;
}

export function isCached(kind: LookupKind, text: string, language: LookupLanguage): boolean {
  return cache.has(`${kind}|${language}|${text.toLowerCase()}`);
}
