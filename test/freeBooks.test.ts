import { describe, expect, it } from "vitest";
import { freeBooksFor } from "../src/catalog/freeBooks.ts";
import { LOCALES } from "../src/i18n/locales.ts";

interface SchemaNode {
  type?: "object" | "array" | "string" | "integer";
  required?: string[];
  properties?: Record<string, SchemaNode>;
  additionalProperties?: boolean;
  items?: SchemaNode;
  maxItems?: number;
  minLength?: number;
  pattern?: string;
}

const JSON_FILES = import.meta.glob<unknown>("../src/catalog/books/*.json", {
  eager: true,
  import: "default",
});

const SCHEMA = JSON_FILES["../src/catalog/books/schema.json"] as SchemaNode;

const DATA_FILES = Object.entries(JSON_FILES)
  .filter(([path]) => !path.endsWith("/schema.json"))
  .map(([path, data]) => ({
    language: path.replace(/^.*\//, "").replace(/\.json$/, ""),
    data: data as { books: { id: string; language: string; url: string }[] },
  }));

function schemaErrors(value: unknown, node: SchemaNode, at = "$"): string[] {
  switch (node.type) {
    case "object": {
      if (typeof value !== "object" || value === null || Array.isArray(value))
        return [`${at} is not an object`];
      const record = value as Record<string, unknown>;
      const properties = node.properties ?? {};
      return [
        ...(node.required ?? []).filter((key) => !(key in record)).map((key) => `${at}.${key} is missing`),
        ...Object.keys(record)
          .filter((key) => node.additionalProperties === false && !(key in properties))
          .map((key) => `${at}.${key} is not allowed`),
        ...Object.entries(record).flatMap(([key, child]) =>
          properties[key] ? schemaErrors(child, properties[key], `${at}.${key}`) : [],
        ),
      ];
    }
    case "array": {
      if (!Array.isArray(value)) return [`${at} is not an array`];
      return [
        ...(node.maxItems !== undefined && value.length > node.maxItems
          ? [`${at} has more than ${node.maxItems} items`]
          : []),
        ...value.flatMap((item, index) =>
          node.items ? schemaErrors(item, node.items, `${at}[${index}]`) : [],
        ),
      ];
    }
    case "string": {
      if (typeof value !== "string") return [`${at} is not a string`];
      return [
        ...(node.minLength !== undefined && value.length < node.minLength ? [`${at} is too short`] : []),
        ...(node.pattern && !new RegExp(node.pattern).test(value)
          ? [`${at} does not match ${node.pattern}`]
          : []),
      ];
    }
    case "integer":
      return Number.isInteger(value) ? [] : [`${at} is not an integer`];
    default:
      return [];
  }
}

describe("freeBooksFor", () => {
  it("gives a language its own books when it has enough", () => {
    const czech = freeBooksFor("cs");
    expect(czech.language).toBe("cs");
    expect(czech.books[0]?.title).toBe("R.U.R.");
    expect(freeBooksFor("de").books[0]?.title).toBe("Die Verwandlung");
    expect(freeBooksFor("ja").books[0]?.title).toBe("羅生門");
  });

  it("falls back to English where a language has too few", () => {
    for (const locale of ["sk", "uk", "ru", "tr", "ar", "hi", "ko", "id"] as const) {
      const shelf = freeBooksFor(locale);
      expect(shelf.language).toBe("en");
      expect(shelf.books[0]?.title).toBe("The Adventures of Sherlock Holmes");
    }
  });

  it("offers 4 to 8 unique books for every locale", () => {
    for (const { code } of LOCALES) {
      const { books } = freeBooksFor(code);
      expect(books.length).toBeGreaterThanOrEqual(4);
      expect(books.length).toBeLessThanOrEqual(8);
      expect(new Set(books.map((book) => book.id)).size).toBe(books.length);
    }
  });

  it("opens a book by the EPUB link from its data file", () => {
    const czech = freeBooksFor("cs").books[0];
    expect(czech?.url).toBe("https://www.gutenberg.org/cache/epub/13083/pg13083-images-3.epub");
    expect(czech?.cover).toBe("https://www.gutenberg.org/cache/epub/13083/pg13083.cover.medium.jpg");
  });
});

describe("book data files", () => {
  it("are named after a UI language", () => {
    const codes = LOCALES.map((locale) => locale.code as string);
    for (const { language } of DATA_FILES) expect(codes, language).toContain(language);
    expect(DATA_FILES.length).toBeGreaterThan(1);
  });

  it("match the schema", () => {
    for (const { language, data } of DATA_FILES) expect(schemaErrors(data, SCHEMA), language).toEqual([]);
  });

  it("put each book in the file of its language", () => {
    for (const { language, data } of DATA_FILES)
      for (const book of data.books) expect(book.language, book.id).toBe(language);
  });

  it("never repeat a book id or EPUB link", () => {
    const books = DATA_FILES.flatMap(({ data }) => data.books);
    expect(new Set(books.map((book) => book.id)).size).toBe(books.length);
    expect(new Set(books.map((book) => book.url)).size).toBe(books.length);
  });
});

describe("schema check", () => {
  const book = {
    id: "gutenberg-1",
    source: "gutenberg",
    title: "T",
    author: "A",
    language: "en",
    url: "https://example.org/a.epub",
    cover: "https://example.org/a.jpg",
  };

  it("accepts a valid file", () => {
    expect(schemaErrors({ books: [book] }, SCHEMA)).toEqual([]);
    expect(schemaErrors({ books: [{ ...book, year: 1900, subjects: ["Fiction"] }] }, SCHEMA)).toEqual([]);
  });

  it("names what is wrong", () => {
    const { cover: _cover, ...noCover } = book;
    expect(schemaErrors({ books: [noCover] }, SCHEMA)).toEqual(["$.books[0].cover is missing"]);
    expect(schemaErrors({ books: [{ ...book, isbn: "x" }] }, SCHEMA)).toEqual([
      "$.books[0].isbn is not allowed",
    ]);
    expect(schemaErrors({ books: [{ ...book, url: "http://example.org/a.epub" }] }, SCHEMA)).toEqual([
      expect.stringContaining("$.books[0].url does not match"),
    ]);
    expect(schemaErrors({ books: [{ ...book, year: "1900" }] }, SCHEMA)).toEqual([
      "$.books[0].year is not an integer",
    ]);
    expect(schemaErrors({ books: Array(9).fill(book) }, SCHEMA)).toEqual(["$.books has more than 8 items"]);
  });
});
