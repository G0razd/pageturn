export const LOOKUP_LANGUAGES = [
  "en",
  "cs",
  "sk",
  "de",
  "fr",
  "es",
  "it",
  "pt",
  "pl",
  "nl",
  "ru",
  "uk",
  "ja",
  "zh",
  "ko",
  "ar",
  "hi",
  "el",
  "he",
] as const;

export type LookupLanguage = (typeof LOOKUP_LANGUAGES)[number];

type Script = "latin" | "cyrillic" | "greek" | "arabic" | "hebrew" | "han" | "kana" | "hangul" | "devanagari";

const SCRIPT_RANGES: [Script, RegExp][] = [
  ["kana", /[\u3040-\u30FF\u31F0-\u31FF]/gu],
  ["han", /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/gu],
  ["hangul", /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/gu],
  ["cyrillic", /[\u0400-\u04FF]/gu],
  ["greek", /[\u0370-\u03FF\u1F00-\u1FFF]/gu],
  ["arabic", /[\u0600-\u06FF\u0750-\u077F]/gu],
  ["hebrew", /[\u0590-\u05FF]/gu],
  ["devanagari", /[\u0900-\u097F]/gu],
  ["latin", /[A-Za-z\u00C0-\u024F]/gu],
];

const LATIN_LANGUAGES: readonly LookupLanguage[] = [
  "en",
  "cs",
  "sk",
  "de",
  "fr",
  "es",
  "it",
  "pt",
  "pl",
  "nl",
];

const THREE_LETTER_CODES: Record<string, LookupLanguage> = {
  eng: "en",
  ces: "cs",
  cze: "cs",
  slk: "sk",
  slo: "sk",
  deu: "de",
  ger: "de",
  fra: "fr",
  fre: "fr",
  spa: "es",
  ita: "it",
  por: "pt",
  pol: "pl",
  nld: "nl",
  dut: "nl",
  rus: "ru",
  ukr: "uk",
  jpn: "ja",
  zho: "zh",
  chi: "zh",
  kor: "ko",
  ara: "ar",
  hin: "hi",
  ell: "el",
  gre: "el",
  heb: "he",
};

const DISTINCTIVE_LATIN: [string, LookupLanguage[]][] = [
  ["ěřů", ["cs"]],
  ["šč", ["cs", "sk"]],
  ["ž", ["cs", "sk", "pl"]],
  ["ťďň", ["cs", "sk"]],
  ["ľĺŕô", ["sk"]],
  ["ä", ["de", "sk"]],
  ["öüß", ["de"]],
  ["ñ¿¡", ["es"]],
  ["ã", ["pt"]],
  ["õ", ["pt"]],
  ["ç", ["fr", "pt"]],
  ["àù", ["fr", "it"]],
  ["è", ["fr", "it"]],
  ["œ", ["fr"]],
  ["ìò", ["it"]],
  ["ąęłśźżćń", ["pl"]],
];

const UKRAINIAN_LETTERS = /[іїєґ]/i;
const RUSSIAN_LETTERS = /[ыэъё]/i;

const isLookupLanguage = (code: string): code is LookupLanguage =>
  (LOOKUP_LANGUAGES as readonly string[]).includes(code);

export function normalizeLanguage(tag: string | undefined): LookupLanguage | undefined {
  const primary = tag?.trim().toLowerCase().split(/[-_]/)[0];
  if (!primary) return undefined;
  if (isLookupLanguage(primary)) return primary;
  return THREE_LETTER_CODES[primary];
}

function dominantScript(text: string): Script | undefined {
  if (text.match(SCRIPT_RANGES[0]![1])) return "kana";
  let best: Script | undefined;
  let bestCount = 0;
  for (const [script, pattern] of SCRIPT_RANGES) {
    const count = text.match(pattern)?.length ?? 0;
    if (count > bestCount) {
      best = script;
      bestCount = count;
    }
  }
  return best;
}

function detectLatin(text: string, book: LookupLanguage | undefined): LookupLanguage {
  const lower = text.toLowerCase();
  const scores = new Map<LookupLanguage, number>();
  for (const [letters, languages] of DISTINCTIVE_LATIN) {
    let hits = 0;
    for (const letter of letters) hits += lower.split(letter).length - 1;
    if (hits === 0) continue;
    for (const language of languages) scores.set(language, (scores.get(language) ?? 0) + hits);
  }
  const bookIsLatin = book !== undefined && LATIN_LANGUAGES.includes(book);
  if (scores.size === 0) return bookIsLatin ? book : "en";
  if (bookIsLatin && scores.has(book)) return book;
  let best: LookupLanguage = "en";
  let bestScore = 0;
  for (const [language, score] of scores) {
    if (score > bestScore) {
      best = language;
      bestScore = score;
    }
  }
  return best;
}

export function detectLanguage(text: string, bookLanguage?: string): LookupLanguage {
  const book = normalizeLanguage(bookLanguage);
  switch (dominantScript(text)) {
    case "kana":
      return "ja";
    case "han":
      return book === "ja" ? "ja" : "zh";
    case "hangul":
      return "ko";
    case "greek":
      return "el";
    case "hebrew":
      return "he";
    case "arabic":
      return "ar";
    case "devanagari":
      return "hi";
    case "cyrillic":
      if (UKRAINIAN_LETTERS.test(text)) return "uk";
      if (RUSSIAN_LETTERS.test(text)) return "ru";
      return book === "uk" ? "uk" : "ru";
    case "latin":
      return detectLatin(text, book);
    default:
      return book ?? "en";
  }
}
