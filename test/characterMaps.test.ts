// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { characterMaps, characterMapsCache } from "../scripts/character-maps.mjs";
import { configureAssets } from "../src/book/assets.ts";
import { openBook } from "../src/book/open.ts";
import type { PagedBook } from "../src/book/types.ts";
import { downloadBlob } from "../src/export/download.ts";
import { runExport } from "../src/export/runExport.ts";
import { setActiveLocale } from "../src/i18n/translate.ts";
import { searchUnits } from "../src/search/search.ts";
import { cjkPdfFile, type CjkFont } from "./cjkPdfFile.ts";
import { prepareNodePdf } from "./pdfFile.ts";

vi.mock("../src/export/download.ts", () => ({ copyAllText: vi.fn(), downloadBlob: vi.fn() }));

beforeAll(prepareNodePdf);

beforeEach(() => {
  setActiveLocale("en");
  vi.clearAllMocks();
  configureAssets({ pdfCharacterMaps: "node_modules/pdfjs-dist/cmaps" });
});

const open = async (font: CjkFont, codes: string) =>
  (await openBook(cjkPdfFile(font, codes), "lamp.pdf")) as PagedBook;

const JAPANESE: CjkFont = { encoding: "90ms-RKSJ-H", collection: "Japan1" };
const CHINESE: CjkFont = { encoding: "UniGB-UCS2-H", collection: "GB1" };

describe("a PDF that names a standard character map", () => {
  it.each([
    ["Japanese", JAPANESE, "939591e48ee782cd", "燈台守は"],
    ["Chinese", CHINESE, "706f585476845149", "灯塔的光"],
    ["Identity-H Japanese", { encoding: "Identity-H", collection: "Japan1" } as const, "034b034d", "あい"],
  ])("gives its %s text", async (_name, font, codes, text) => {
    const book = await open(font, codes);
    expect(await book.pageText(0)).toBe(text);
  });

  it("is found by search and saved as TXT", async () => {
    const book = await open(JAPANESE, "939591e48ee782cd");
    const hits = await searchUnits(book.pageCount, book.pageText, "台守");
    expect(hits.map(({ unit, start, match }) => [unit, start, match])).toEqual([[0, 1, "台守"]]);
    await runExport(book, "txt");
    const saved = await vi.mocked(downloadBlob).mock.calls[0]![0].arrayBuffer();
    expect(new TextDecoder().decode(saved)).toContain("燈台守は");
  });
});

describe("the character maps of the app", () => {
  it("are built from pdf.js with their licence, at an address of their version", () => {
    const { generateBundle } = characterMaps() as unknown as { generateBundle: () => void };
    const emitFile = vi.fn();
    generateBundle.call({ emitFile });
    const names = emitFile.mock.calls.map(([file]) => file.fileName);
    expect(names).toHaveLength(169);
    expect(names).toContain("assets/cmaps-4.10.38/90ms-RKSJ-H.bcmap");
    expect(names).toContain("assets/cmaps-4.10.38/LICENSE");
    expect(import.meta.env.CHARACTER_MAPS).toBe("/assets/cmaps-4.10.38/");
  });

  it("are kept for reading offline", () => {
    const address = "https://books.test/assets/cmaps-4.10.38/90ms-RKSJ-H.bcmap";
    expect(characterMapsCache.urlPattern.test(address)).toBe(true);
    expect(characterMapsCache.handler).toBe("CacheFirst");
  });
});
