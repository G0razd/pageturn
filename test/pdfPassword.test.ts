// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { openBook } from "../src/book/open.ts";
import type { AskPassword } from "../src/book/types.ts";
import { convertFile } from "../src/convert/convertFile.ts";
import { setActiveLocale } from "../src/i18n/translate.ts";

vi.mock("../src/export/runExport.ts", () => ({
  runExport: vi.fn(async (book: { pageCount: number }) => ({
    kind: "downloaded",
    fileName: `${book.pageCount} page.txt`,
  })),
}));

const PROTECTED_PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[4 0 R]/Count 1>>endobj
3 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
4 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj
trailer<</Size 5/Root 1 0 R/ID[<0123456789abcdef0123456789abcdef><0123456789abcdef0123456789abcdef>]/Encrypt<</Filter/Standard/V 1/R 2/O<4ddaf769c7bcf3573f2f01154077859c37371249a35e51e84539aa9419a22f61>/U<801e2ffbb32c82591f0af6426fedb5bca3a78055f59f084fa003daa5c7ffc06a>/P -4>>>>
%%EOF`;

const file = (bytes: Uint8Array) => new Blob([bytes.slice().buffer]);
const protectedPdf = () => file(strToU8(PROTECTED_PDF));

function reader(...answers: string[]) {
  const asked: boolean[] = [];
  const ask: AskPassword = async (wrong) => {
    asked.push(wrong);
    const answer = answers.shift();
    if (answer === undefined) throw new Error("left");
    return answer;
  };
  return { asked, ask };
}

beforeAll(async () => {
  const { GlobalWorkerOptions } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  await import("../src/book/pdf.ts");
  GlobalWorkerOptions.workerSrc = new URL(
    GlobalWorkerOptions.workerSrc.replace(/^\//, "../").replace(/[?].*$/, ""),
    import.meta.url,
  ).href;
  Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
      const source = new FileReader();
      source.onload = () => resolve(source.result as ArrayBuffer);
      source.readAsArrayBuffer(this);
    });
  };
});

beforeEach(() => setActiveLocale("en"));

describe("a PDF with a password", () => {
  it("asks, asks again after a wrong password and opens with the right one", async () => {
    const { asked, ask } = reader("Lantern", "lantern");
    const book = await openBook(protectedPdf(), "tales.pdf", ask);
    expect(asked).toEqual([false, true]);
    expect(book.kind === "paged" && book.pageCount).toBe(1);
  });

  it("stops when the reader leaves the question", async () => {
    const { asked, ask } = reader();
    await expect(openBook(protectedPdf(), "tales.pdf", ask)).rejects.toThrow("This PDF needs a password.");
    expect(asked).toEqual([false]);
  });

  it("says what to do, in the reader's language, where nobody can be asked", async () => {
    setActiveLocale("cs");
    await expect(openBook(protectedPdf(), "tales.pdf")).rejects.toThrow("Toto PDF je chráněné heslem.");
  });

  it("asks for a PDF inside a ZIP too", async () => {
    const { asked, ask } = reader("lantern");
    const zip = file(zipSync({ "tales.pdf": strToU8(PROTECTED_PDF) }));
    const book = await openBook(zip, "tales.zip", ask);
    expect(asked).toEqual([false]);
    expect(book.format).toBe("pdf");
  });

  it("asks in the converter", async () => {
    const { asked, ask } = reader("wrong", "lantern");
    const context = { signal: new AbortController().signal, onProgress: () => undefined, askPassword: ask };
    const result = await convertFile(protectedPdf(), "tales.pdf", "txt", context);
    expect(asked).toEqual([false, true]);
    expect(result).toEqual({ kind: "downloaded", fileName: "1 page.txt" });
  });
});
