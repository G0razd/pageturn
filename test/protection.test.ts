// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { openEpub } from "../src/book/epub.ts";
import { openBook } from "../src/book/open.ts";
import { convertFile } from "../src/convert/convertFile.ts";
import { runExport } from "../src/export/runExport.ts";
import { mobiFile } from "./mobiFile.ts";

vi.mock("../src/export/runExport.ts", () => ({
  runExport: vi.fn(async () => ({ kind: "downloaded", fileName: "lantern.txt" })),
}));

const REFUSAL =
  "This book is copy-protected (DRM), so Pageturn cannot open it. Open it in the app of the shop or library it came from.";
const AES = "http://www.w3.org/2001/04/xmlenc#aes128-cbc";
const IDPF_FONT = "http://www.idpf.org/2008/embedding";
const ADOBE_FONT = "http://ns.adobe.com/pdf/enc#RC";

const CONTAINER =
  '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
const PACKAGE =
  '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:12345678-1234-1234-1234-123456789abc</dc:identifier><dc:title>Lantern Tales</dc:title></metadata><manifest><item id="one" href="part%20one.xhtml" media-type="application/xhtml+xml"/><item id="font" href="lamp.otf" media-type="font/otf"/></manifest><spine><itemref idref="one"/></spine></package>';
const CHAPTER =
  '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>One</title></head><body><p>The lantern burned.</p></body></html>';

const encrypted = (algorithm: string, uri: string) =>
  `<enc:EncryptedData xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptionMethod Algorithm="${algorithm}"/><enc:CipherData><enc:CipherReference URI="${uri}"/></enc:CipherData></enc:EncryptedData>`;

function epubFile(...listed: string[]): Blob {
  const files = {
    "META-INF/container.xml": CONTAINER,
    "META-INF/encryption.xml": `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container">${listed.join("")}</encryption>`,
    "OEBPS/book.opf": PACKAGE,
    "OEBPS/part one.xhtml": CHAPTER,
    "OEBPS/lamp.otf": "font",
  };
  const bytes = zipSync(
    Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])),
  );
  return { arrayBuffer: async () => new Uint8Array(bytes).buffer } as unknown as Blob;
}

const convert = (encryption: number) =>
  convertFile(mobiFile(encryption), "lantern.mobi", "txt", {
    signal: new AbortController().signal,
    onProgress: () => undefined,
  });

beforeEach(() => vi.mocked(runExport).mockClear());

describe("a Kindle book", () => {
  it.each([
    [1, "lantern.mobi"],
    [2, "lantern.mobi"],
    [2, "lantern.azw3"],
  ])("is refused with encryption %i as %s", async (encryption, name) => {
    await expect(openBook(mobiFile(encryption), name)).rejects.toThrow(REFUSAL);
  });

  it("opens without encryption", async () => {
    const book = await openBook(mobiFile(0), "lantern.mobi");
    expect(book.kind === "reflow" && book.chapters.map(({ text }) => text)).toEqual(["The lantern burned."]);
  });

  it("is converted only without encryption", async () => {
    await expect(convert(2)).rejects.toThrow(REFUSAL);
    expect(runExport).not.toHaveBeenCalled();
    await convert(0);
    expect(runExport).toHaveBeenCalledTimes(1);
  });
});

describe("an EPUB", () => {
  it.each(["OEBPS/part%20one.xhtml", "OEBPS/part one.xhtml"])(
    "is refused when the chapter %s is encrypted",
    async (uri) => {
      const file = epubFile(encrypted(IDPF_FONT, "OEBPS/lamp.otf"), encrypted(AES, uri));
      await expect(openEpub(file)).rejects.toThrow(REFUSAL);
    },
  );

  it.each([
    ["the IDPF font algorithm", IDPF_FONT, "OEBPS/lamp.otf"],
    ["the Adobe font algorithm", ADOBE_FONT, "OEBPS/lamp.otf"],
    ["the IDPF font algorithm on a chapter", IDPF_FONT, "OEBPS/part%20one.xhtml"],
    ["the Adobe font algorithm on a chapter", ADOBE_FONT, "OEBPS/part%20one.xhtml"],
    ["another algorithm on a font only", AES, "OEBPS/lamp.otf"],
    ["a file the book does not have", AES, "OEBPS/gone.xhtml"],
  ])("opens with %s", async (_, algorithm, uri) => {
    const book = await openEpub(epubFile(encrypted(algorithm, uri)));
    expect(book.chapters.map(({ text }) => text)).toEqual(["The lantern burned."]);
  });
});
