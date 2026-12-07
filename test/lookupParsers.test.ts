import { describe, expect, it } from "vitest";
import { parseFreeDictionary, parseWiktionary } from "../src/lookup/dictionary.ts";
import { parseSearchTitle, parseSummary } from "../src/lookup/wikipedia.ts";

const freeDictionary = [
  {
    word: "rose",
    phonetic: "/ɹəʊz/",
    phonetics: [
      { text: "/ɹəʊz/", audio: "https://api.dictionaryapi.dev/media/pronunciations/en/rose-1-uk.mp3" },
    ],
    meanings: [
      {
        partOfSpeech: "noun",
        definitions: [
          { definition: "A shrub of the genus Rosa.", synonyms: [], antonyms: [] },
          {
            definition: "A flower of the rose plant.",
            example: "She wore a rose.",
            synonyms: [],
            antonyms: [],
          },
          { definition: "A third.", synonyms: [], antonyms: [] },
          { definition: "A fourth.", synonyms: [], antonyms: [] },
          { definition: "A fifth.", synonyms: [], antonyms: [] },
        ],
      },
      {
        partOfSpeech: "verb",
        definitions: [{ definition: "Past tense of rise.", synonyms: [], antonyms: [] }],
      },
    ],
  },
];

const wiktionary = {
  en: [
    {
      partOfSpeech: "Noun",
      language: "English",
      definitions: [
        {
          definition:
            'A <a rel="mw:WikiLink" href="/wiki/shrub" title="shrub">shrub</a> of the genus <i>Rosa</i>.',
          examples: ["A <b>rose</b> by any other name."],
        },
        { definition: '<span class="usage-label-sense"></span>' },
      ],
    },
  ],
  cs: [
    {
      partOfSpeech: "Podstatné jméno",
      language: "Czech",
      definitions: [{ definition: "<a>růže</a>", parsedExamples: [{ example: "Voní <i>růže</i>." }] }],
    },
  ],
};

describe("parseFreeDictionary", () => {
  it("reads word, phonetic, parts of speech, examples and caps definitions at four", () => {
    const entry = parseFreeDictionary(freeDictionary, "rose");
    expect(entry?.word).toBe("rose");
    expect(entry?.phonetic).toBe("/ɹəʊz/");
    expect(entry?.meanings.map((meaning) => meaning.partOfSpeech)).toEqual(["noun", "verb"]);
    expect(entry?.meanings[0]?.definitions).toHaveLength(4);
    expect(entry?.meanings[0]?.definitions[1]).toEqual({
      text: "A flower of the rose plant.",
      example: "She wore a rose.",
    });
    expect(entry?.source.label).toBe("Free Dictionary API");
  });

  it("returns null for the not-found object and for garbage", () => {
    expect(parseFreeDictionary({ title: "No Definitions Found" }, "x")).toBeNull();
    expect(parseFreeDictionary(null, "x")).toBeNull();
    expect(parseFreeDictionary([{ word: "x", meanings: [] }], "x")).toBeNull();
  });
});

describe("parseWiktionary", () => {
  it("picks the group of the detected language", () => {
    const entry = parseWiktionary(wiktionary, "růže", "cs");
    expect(entry?.meanings).toEqual([
      { partOfSpeech: "Podstatné jméno", definitions: [{ text: "růže", example: "Voní růže." }] },
    ]);
  });

  it("falls back to the English group", () => {
    const entry = parseWiktionary(wiktionary, "rose", "de");
    expect(entry?.meanings[0]?.partOfSpeech).toBe("Noun");
  });

  it("turns HTML into plain text and skips empty definitions", () => {
    const definitions = parseWiktionary(wiktionary, "rose", "en")?.meanings[0]?.definitions;
    expect(definitions).toEqual([
      { text: "A shrub of the genus Rosa.", example: "A rose by any other name." },
    ]);
  });

  it("links to the English Wiktionary page of the word", () => {
    expect(parseWiktionary(wiktionary, "rose", "en")?.source).toEqual({
      label: "Wiktionary, CC BY-SA",
      url: "https://en.wiktionary.org/wiki/rose",
    });
  });

  it("returns null without a usable group", () => {
    expect(parseWiktionary({ nl: wiktionary.en }, "x", "cs")).toBeNull();
    expect(parseWiktionary(null, "x", "en")).toBeNull();
  });
});

describe("parseSummary", () => {
  const summary = {
    type: "standard",
    title: "Praha",
    thumbnail: { source: "https://thumb.wikimedia.org/praha.jpg", width: 330, height: 586 },
    extract: "Praha je hlavní město Česka.",
    content_urls: { desktop: { page: "https://cs.wikipedia.org/wiki/Praha" } },
  };

  it("reads title, extract, thumbnail and page url", () => {
    expect(parseSummary(summary, "cs")).toEqual({
      title: "Praha",
      extract: "Praha je hlavní město Česka.",
      url: "https://cs.wikipedia.org/wiki/Praha",
      thumbnail: "https://thumb.wikimedia.org/praha.jpg",
      language: "cs",
    });
  });

  it("works without a thumbnail", () => {
    const { thumbnail: _unused, ...plain } = summary;
    expect(parseSummary(plain, "cs")?.thumbnail).toBeUndefined();
  });

  it("returns null for the 404 body and for an empty extract", () => {
    expect(parseSummary({ status: 404, type: "Internal error" }, "en")).toBeNull();
    expect(parseSummary({ ...summary, extract: "" }, "cs")).toBeNull();
  });
});

describe("parseSearchTitle", () => {
  it("returns the key of the top hit", () => {
    const search = { pages: [{ id: 9232, key: "Eiffel_Tower", title: "Eiffel Tower" }] };
    expect(parseSearchTitle(search)).toBe("Eiffel_Tower");
  });

  it("returns null without hits", () => {
    expect(parseSearchTitle({ pages: [] })).toBeNull();
  });
});
