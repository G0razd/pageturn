import type { LookupLanguage } from "./language.ts";
import { asArray, asRecord, asString, htmlToText } from "./text.ts";

interface DefinitionItem {
  text: string;
  example?: string;
}

interface Meaning {
  partOfSpeech: string;
  definitions: DefinitionItem[];
}

export interface DefinitionEntry {
  word: string;
  phonetic?: string;
  meanings: Meaning[];
  source: { label: string; url: string };
}

const MAX_MEANINGS = 4;
const MAX_DEFINITIONS = 4;

export function parseFreeDictionary(json: unknown, word: string): DefinitionEntry | null {
  const entries = asArray(json)
    .map(asRecord)
    .filter((item) => item !== undefined);
  const first = entries[0];
  if (!first) return null;
  const phonetic =
    asString(first.phonetic) ??
    asArray(first.phonetics)
      .map((item) => asString(asRecord(item)?.text))
      .find(Boolean);
  const meanings: Meaning[] = [];
  for (const entry of entries) {
    for (const raw of asArray(entry.meanings)) {
      const meaning = asRecord(raw);
      const partOfSpeech = asString(meaning?.partOfSpeech);
      const definitions: DefinitionItem[] = [];
      for (const rawDefinition of asArray(meaning?.definitions)) {
        const definition = asRecord(rawDefinition);
        const text = asString(definition?.definition);
        if (!text) continue;
        const example = asString(definition?.example);
        definitions.push(example ? { text, example } : { text });
        if (definitions.length === MAX_DEFINITIONS) break;
      }
      if (partOfSpeech && definitions.length) meanings.push({ partOfSpeech, definitions });
    }
  }
  if (!meanings.length) return null;
  return {
    word: asString(first.word) ?? word,
    phonetic,
    meanings: meanings.slice(0, MAX_MEANINGS),
    source: { label: "Free Dictionary API", url: "https://dictionaryapi.dev/" },
  };
}

function wiktionaryExample(definition: Record<string, unknown>): string | undefined {
  const parsed = asArray(definition.parsedExamples)
    .map((item) => htmlToText(asString(asRecord(item)?.example) ?? ""))
    .find(Boolean);
  if (parsed) return parsed;
  return asArray(definition.examples)
    .map((item) => htmlToText(asString(item) ?? ""))
    .find(Boolean);
}

export function parseWiktionary(
  json: unknown,
  word: string,
  language: LookupLanguage,
): DefinitionEntry | null {
  const groups = asRecord(json);
  if (!groups) return null;
  const group = asArray(groups[language]).length ? groups[language] : groups.en;
  const meanings: Meaning[] = [];
  for (const raw of asArray(group)) {
    const part = asRecord(raw);
    const partOfSpeech = asString(part?.partOfSpeech);
    const definitions: DefinitionItem[] = [];
    for (const rawDefinition of asArray(part?.definitions)) {
      const definition = asRecord(rawDefinition);
      if (!definition) continue;
      const text = htmlToText(asString(definition.definition) ?? "");
      if (!text) continue;
      const example = wiktionaryExample(definition);
      definitions.push(example ? { text, example } : { text });
      if (definitions.length === MAX_DEFINITIONS) break;
    }
    if (partOfSpeech && definitions.length) meanings.push({ partOfSpeech, definitions });
  }
  if (!meanings.length) return null;
  return {
    word,
    meanings: meanings.slice(0, MAX_MEANINGS),
    source: {
      label: "Wiktionary, CC BY-SA",
      url: `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}`,
    },
  };
}
