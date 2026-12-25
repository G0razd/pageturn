import { describe, expect, it } from "vitest";
import { detectFormat } from "../src/book/open.ts";
import { decodeHtml, decodeText } from "../src/book/text.ts";

const bytesOf = (...parts: (string | number)[]) =>
  Uint8Array.from(
    parts.flatMap((part) => (typeof part === "number" ? [part] : [...new TextEncoder().encode(part)])),
  );

const utf16 = (text: string, littleEndian: boolean) => {
  const view = new DataView(new ArrayBuffer(2 + text.length * 2));
  view.setUint16(0, 0xfeff, littleEndian);
  Array.from(text, (char, index) => view.setUint16(2 + index * 2, char.charCodeAt(0), littleEndian));
  return new Uint8Array(view.buffer);
};

describe("decodeHtml", () => {
  const latin2 = (declaration: string) =>
    bytesOf(declaration, "<p>", 0xb9, "koda, ", 0xbb, "uk, ", 0xbe, "ena, ", 0xa9, 0xab, 0xae, "</p>");

  it("reads the charset a page declares in a meta tag or the XML prolog", () => {
    const declarations = [
      '<meta charset="iso-8859-2">',
      '<META http-equiv="Content-Type" content="text/html; charset=ISO-8859-2">',
      '<?xml version="1.0" encoding="iso-8859-2"?>',
    ];
    for (const declaration of declarations)
      expect(decodeHtml(latin2(declaration))).toBe(`${declaration}<p>škoda, ťuk, žena, ŠŤŽ</p>`);
  });

  it("ignores a declaration inside a comment and one it does not know", () => {
    const russian = '<!-- <meta charset="koi8-r"> --><meta charset="windows-1251">';
    expect(decodeHtml(bytesOf(russian, 0xc4, 0xe0))).toBe(`${russian}Да`);
    expect(decodeHtml(bytesOf('<meta charset="nonsense">caf', 0xe9))).toBe('<meta charset="nonsense">café');
  });

  it("keeps a UTF-8 page that declares another charset", () => {
    expect(decodeHtml(bytesOf('<meta charset="iso-8859-2">žluťoučký'))).toBe(
      '<meta charset="iso-8859-2">žluťoučký',
    );
  });

  it("reads Windows-1250 bytes declared as iso-8859-2 as Windows-1250", () => {
    expect(
      decodeHtml(bytesOf('<meta charset="iso-8859-2">', 0x9a, "koda, ", 0x9e, "ena, ", 0xbe, "ad")),
    ).toBe('<meta charset="iso-8859-2">škoda, žena, ľad');
  });

  it("reads a mislabelled Slovak page with Western letters as Windows-1250", () => {
    expect(decodeHtml(bytesOf('<meta charset="iso-8859-2">', 0x84, 0xbe, "ad, m", 0xf4, "j"))).toBe(
      '<meta charset="iso-8859-2">„ľad, môj',
    );
  });

  it("does not trust a page that says iso-8859-1, utf-8 or utf-16 but holds Czech letters", () => {
    const czech = ["p", 0xf8, 0xed, "li", 0x9a, " ", 0x9e, "lut", 0xfd];
    for (const charset of ["iso-8859-1", "utf-8", "utf-16"])
      expect(decodeHtml(bytesOf(`<meta charset="${charset}">`, ...czech))).toBe(
        `<meta charset="${charset}">příliš žlutý`,
      );
  });

  it("does not trust a declared charset that leaves most letters broken", () => {
    expect(decodeHtml(bytesOf('<meta charset="shift_jis">caf', 0xe9, " cr", 0xe8, "me"))).toBe(
      '<meta charset="shift_jis">café crème',
    );
  });
});

describe("decodeText", () => {
  it("keeps a Czech UTF-8 text readable around a cut-off byte", () => {
    expect(decodeText(bytesOf("Příliš žluťoučký k", 0xc5, " úpěl"))).toBe("Příliš žluťoučký kĹ úpěl");
    expect(decodeText(bytesOf("Příliš žluťoučký k", 0xc5))).toBe("Příliš žluťoučký kĹ");
  });

  it("reads a stray Windows byte in a Western UTF-8 text as its Windows-1252 character", () => {
    expect(decodeText(bytesOf("à la crème brûlée, l", 0x92, "été, p", 0xe8, "re 😀"))).toBe(
      "à la crème brûlée, l’été, père 😀",
    );
  });

  it("reads UTF-16 with a byte order mark in both byte orders", () => {
    expect(decodeText(utf16("Příliš", true))).toBe("Příliš");
    expect(decodeText(utf16("Příliš", false))).toBe("Příliš");
  });
});

describe("detectFormat with UTF-16", () => {
  const detect = (text: string, name: string) => detectFormat(new Blob([utf16(text, true)]), name);

  it("accepts text and HTML", async () => {
    expect(await detect("Příliš", "kniha.txt")).toBe("txt");
    expect(await detect("<html><body>Příliš", "kniha.bin")).toBe("html");
    expect(await detectFormat(new Blob([utf16("Příliš", false)]), "kniha.txt")).toBe("txt");
  });

  it("still refuses FB2 and binary files", async () => {
    expect(await detect("<FictionBook>", "kniha.fb2")).toBeNull();
    expect(await detect("<root/>", "kniha.fb2")).toBeNull();
    expect(await detectFormat(new Blob([Uint8Array.from([0xff, 0xfe, 0, 0, 0x50, 0])]), "x.txt")).toBeNull();
  });
});
