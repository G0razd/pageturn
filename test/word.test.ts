// @vitest-environment jsdom
import { strToU8, unzipSync, zipSync } from "fflate";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { cleanWordText, readWordDocument } from "../src/book/doc.ts";
import { detectFormat, openBook } from "../src/book/open.ts";
import { parseRtf } from "../src/book/rtf.ts";
import type { ReflowBook, TocItem } from "../src/book/types.ts";

vi.setConfig({ testTimeout: 20_000 });

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

beforeAll(() => {
  let count = 0;
  URL.createObjectURL = () => `blob:test/${++count}`;
  URL.revokeObjectURL = () => {};
  Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(this);
    });
  };
});

const open = async (bytes: Uint8Array, name: string) =>
  (await openBook(new Blob([bytes]), name)) as ReflowBook;

const outline = (items: TocItem[]): unknown[] =>
  items.map((item) => (item.children.length ? [item.label, outline(item.children)] : item.label));

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const paragraph = (text: string, style?: string) =>
  `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const run = (properties: string, text: string) =>
  `<w:r><w:rPr>${properties}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
const listItem = (text: string) =>
  `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
const cell = (text: string) => `<w:tc>${paragraph(text)}</w:tc>`;

function docxFile() {
  const body = [
    paragraph("Zpráva", "Title"),
    paragraph("Úvod před první kapitolou."),
    paragraph("První kapitola", "Heading1"),
    `<w:p>${run("<w:b/>", "tučně")}${run("<w:i/>", "kurzíva")}${run('<w:u w:val="single"/>', "podtrženo")}${run(
      "<w:strike/>",
      "škrtnuto",
    )}${run('<w:vertAlign w:val="superscript"/>', "2")}${run("", " věta")}<w:r><w:footnoteReference w:id="1"/></w:r></w:p>`,
    paragraph("Podkapitola", "Heading2"),
    listItem("Jablko"),
    listItem("Hruška"),
    `<w:tbl><w:tr>${cell("Buňka A")}${cell("Buňka B")}</w:tr></w:tbl>`,
    `<w:p><w:hyperlink r:id="rIdLink"><w:r><w:t>odkaz</w:t></w:r></w:hyperlink></w:p>`,
    `<w:p><w:r><w:drawing><wp:inline><wp:docPr id="1" name="Obr" descr="Obrázek"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:blipFill><a:blip r:embed="rIdImage"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`,
    paragraph("Druhá kapitola", "Heading1"),
    paragraph("Konec."),
  ].join("");
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
    ),
    "word/_rels/document.xml.rels": strToU8(
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rIdNumbering" Type="${REL}/numbering" Target="numbering.xml"/><Relationship Id="rIdFootnotes" Type="${REL}/footnotes" Target="footnotes.xml"/><Relationship Id="rIdImage" Type="${REL}/image" Target="media/image1.png"/><Relationship Id="rIdLink" Type="${REL}/hyperlink" Target="https://example.com/" TargetMode="External"/></Relationships>`,
    ),
    "word/document.xml": strToU8(
      `<w:document ${W} xmlns:r="${REL}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}</w:body></w:document>`,
    ),
    "word/styles.xml": strToU8(
      `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:lang w:val="cs-CZ"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style></w:styles>`,
    ),
    "word/numbering.xml": strToU8(
      `<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
    ),
    "word/footnotes.xml": strToU8(
      `<w:footnotes ${W}><w:footnote w:id="1"><w:p><w:r><w:t>Text poznámky.</w:t></w:r></w:p></w:footnote></w:footnotes>`,
    ),
    "word/media/image1.png": PNG,
    "docProps/core.xml": strToU8(
      '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Výroční zpráva</dc:title><dc:creator>Jana Nováková</dc:creator></cp:coreProperties>',
    ),
  });
}

const M = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
const math = (content: string) => `<m:oMath ${M}>${content}</m:oMath>`;
const mathRun = (text: string, properties = "") =>
  `<m:r>${properties && `<m:rPr>${properties}</m:rPr>`}<m:t xml:space="preserve">${text}</m:t></m:r>`;
const wordRun = (text: string) => run("", text);
const docxBook = (body: string, footnote?: string) => {
  const files = unzipSync(docxFile());
  files["word/document.xml"] = strToU8(`<w:document ${W}><w:body>${body}</w:body></w:document>`);
  if (footnote)
    files["word/footnotes.xml"] = strToU8(
      `<w:footnotes ${W}><w:footnote w:id="1"><w:p>${footnote}</w:p></w:footnote></w:footnotes>`,
    );
  return open(zipSync(files), "vzorce.docx");
};
const formulaHtml = async (content: string) =>
  (await docxBook(`<w:p>${math(content)}</w:p>`)).chapters[0]!.html.replace(/^<p><math>|<\/math><\/p>$/g, "");

const ODT_NS = [
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"',
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"',
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"',
  'xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"',
  'xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"',
  'xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0"',
  'xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"',
  'xmlns:xlink="http://www.w3.org/1999/xlink"',
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
  'xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"',
].join(" ");

function odtFile() {
  const styles = [
    '<style:style style:name="T1" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>',
    '<style:style style:name="T2" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>',
    '<style:style style:name="T3" style:family="text"><style:text-properties style:text-position="super 58%"/></style:style>',
    '<style:style style:name="P1" style:family="paragraph" style:parent-style-name="Title"/>',
    '<text:list-style style:name="L1"><text:list-level-style-number text:level="1"/></text:list-style>',
  ].join("");
  const body = [
    "<text:sequence-decls/>",
    '<text:p text:style-name="P1">Výroční zpráva</text:p>',
    '<text:h text:outline-level="1">První kapitola</text:h>',
    '<text:p>Text <text:span text:style-name="T1">tučně</text:span> a <text:span text:style-name="T2">kurzíva</text:span> m<text:span text:style-name="T3">2</text:span><text:note text:id="ftn1" text:note-class="footnote"><text:note-citation>1</text:note-citation><text:note-body><text:p>Poznámka pod čarou.</text:p></text:note-body></text:note> a <text:a xlink:href="https://example.com/">odkaz</text:a>.</text:p>',
    '<text:list text:style-name="L1"><text:list-item><text:p>Jedna</text:p></text:list-item><text:list-item><text:p>Dvě</text:p></text:list-item></text:list>',
    '<text:h text:outline-level="2">Podkapitola</text:h>',
    '<table:table><table:table-column/><table:table-row><table:table-cell><text:p>A1</text:p></table:table-cell><table:table-cell table:number-columns-spanned="2"><text:p>B1</text:p></table:table-cell><table:covered-table-cell/></table:table-row></table:table>',
    '<text:p><draw:frame><draw:image xlink:href="Pictures/obr.png"/><svg:title>Obrázek</svg:title></draw:frame></text:p>',
    '<text:h text:outline-level="1">Druhá kapitola</text:h>',
    '<text:p>Konec<text:s text:c="3"/>textu.</text:p>',
  ].join("");
  return zipSync({
    mimetype: [strToU8("application/vnd.oasis.opendocument.text"), { level: 0 }],
    "content.xml": strToU8(
      `<office:document-content ${ODT_NS}><office:automatic-styles>${styles}</office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`,
    ),
    "styles.xml": strToU8(
      `<office:document-styles ${ODT_NS}><office:styles><style:default-style style:family="paragraph"><style:text-properties fo:language="cs" fo:country="CZ"/></style:default-style><style:style style:name="Title" style:family="paragraph"/></office:styles></office:document-styles>`,
    ),
    "meta.xml": strToU8(
      `<office:document-meta ${ODT_NS}><office:meta><dc:title>Výroční zpráva ODT</dc:title><meta:initial-creator>Eva Svobodová</meta:initial-creator></office:meta></office:document-meta>`,
    ),
    "Pictures/obr.png": PNG,
  });
}

const odtOf = (body: string, meta = "", pictures: string[] = [], parts: Record<string, string> = {}) =>
  zipSync({
    mimetype: [strToU8("application/vnd.oasis.opendocument.text"), { level: 0 }],
    "content.xml": strToU8(
      `<office:document-content ${ODT_NS}><office:automatic-styles><text:list-style style:name="L1"><text:list-level-style-number text:level="1"/><text:list-level-style-number text:level="2"/></text:list-style></office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`,
    ),
    "meta.xml": strToU8(
      `<office:document-meta ${ODT_NS}><office:meta>${meta}</office:meta></office:document-meta>`,
    ),
    ...Object.fromEntries(pictures.map((path) => [path, PNG])),
    ...Object.fromEntries(Object.entries(parts).map(([path, text]) => [path, strToU8(text)])),
  });
const odtBook = (body: string, meta?: string, pictures?: string[]) =>
  open(odtOf(body, meta, pictures), "kniha.odt");
const odtHtml = async (body: string, pictures?: string[]) =>
  (await odtBook(body, "", pictures)).chapters.map((chapter) => chapter.html).join("|");
const odtImage = (path: string) => `<draw:image xlink:href="Pictures/${path}"/>`;
const odtHeading = (level: number, text: string) => `<text:h text:outline-level="${level}">${text}</text:h>`;
const odtItem = (content: string) => `<text:list-item>${content}</text:list-item>`;
const odtList = (...items: string[]) => `<text:list text:style-name="L1">${items.join("")}</text:list>`;
const odtNestedList = (...items: string[]) => `<text:list>${items.join("")}</text:list>`;

const odtFormula =
  '<draw:frame><draw:object xlink:href="./Object 1"/><draw:image xlink:href="./ObjectReplacements/Object 1"/><svg:desc>vzorec</svg:desc></draw:frame>';
const odtWithFormula = (parts: Record<string, string>) =>
  open(odtOf(`<text:p>kde ${odtFormula} je rychlost</text:p>`, "", [], parts), "vzorec.odt");

const RTF = String.raw`{\rtf1\ansi\ansicpg1250\deff0\deflang1029{\fonttbl{\f0\fswiss\fcharset238 Arial;}{\f1\fnil\fcharset2 Symbol;}}{\colortbl;\red0\green0\blue0;}{\stylesheet{\s0 Normal;}{\s1\outlinelevel0 heading 1;}{\s2 heading 2;}}{\info{\title Zku\'9aebn\'ed dokument}{\author Ji\'f8\'ed Nov\'e1k}}
\pard\s1 Prvn\'ed kapitola\par
\pard P\'f8\'edli\'9a \'9elu\'9dou\'e8k\'fd k\'f9\'f2 \'fap\'ecl \b\'ef\'e1belsk\'e9\b0  \i k\'f3dy\i0 , \ul podtr\'9eeno\ulnone , \strike pry\'e8\strike0 , H\sub 2\nosupersub O, x\super 2\nosupersub .\par
\pard Unicode \u345?\u382? konec{\super\chftn}{\footnote\pard\plain {\super\chftn} Text pozn\'e1mky.}\par
{\listtext\pard\plain\f1 \'b7\tab}\pard Polo\'9eka\par
\pard\intbl A1\cell B1\cell\row
\pard\intbl A2\cell B2\cell\row
\pard {\field{\*\fldinst{HYPERLINK "https://example.com/"}}{\fldrslt{odkaz}}}\par
{\pict\pngblip 89504e47}\pard\s2 Druh\'e1 \'e8\'e1st\par
\pard Konec.\par
}`;

const latin1 = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
const utf16 = (text: string) => {
  const bytes = new Uint8Array(text.length * 2);
  for (let index = 0; index < text.length; index++) {
    bytes[index * 2] = text.charCodeAt(index) & 0xff;
    bytes[index * 2 + 1] = text.charCodeAt(index) >> 8;
  }
  return bytes;
};

const SECTOR = 512;
const MINI = 64;
const CUTOFF = 4096;
const END = 0xfffffffe;
const FREE = 0xffffffff;

function compoundFile(streams: Record<string, Uint8Array>): Uint8Array {
  const names = Object.keys(streams);
  const small = names.filter((name) => streams[name]!.length < CUTOFF);
  const mini: number[] = [];
  const miniStream: number[] = [];
  const miniStart = new Map<string, number>();
  for (const name of small) {
    const data = streams[name]!;
    const count = Math.max(1, Math.ceil(data.length / MINI));
    miniStart.set(name, miniStream.length / MINI);
    for (let index = 0; index < count; index++) mini.push(index === count - 1 ? END : mini.length + 1);
    const padded = new Uint8Array(count * MINI);
    padded.set(data);
    miniStream.push(...padded);
  }
  const sectorsOf = (length: number) => Math.max(1, Math.ceil(length / SECTOR));
  const runs: { key: string; data: Uint8Array }[] = [
    { key: "dir", data: new Uint8Array(sectorsOf((names.length + 1) * 128) * SECTOR) },
    { key: "minifat", data: new Uint8Array(new Uint32Array(mini).buffer) },
    { key: "ministream", data: new Uint8Array(miniStream) },
    ...names.filter((name) => !small.includes(name)).map((name) => ({ key: name, data: streams[name]! })),
  ];
  const fat: number[] = [0xfffffffd];
  const start = new Map<string, number>();
  for (const runItem of runs) {
    const count = sectorsOf(runItem.data.length);
    start.set(runItem.key, fat.length);
    for (let index = 0; index < count; index++) fat.push(index === count - 1 ? END : fat.length + 1);
  }
  const total = fat.length;
  const out = new Uint8Array(SECTOR * (total + 1));
  const view = new DataView(out.buffer);
  out.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  view.setUint16(0x18, 0x3e, true);
  view.setUint16(0x1a, 3, true);
  view.setUint16(0x1c, 0xfffe, true);
  view.setUint16(0x1e, 9, true);
  view.setUint16(0x20, 6, true);
  view.setUint32(0x2c, 1, true);
  view.setUint32(0x30, start.get("dir")!, true);
  view.setUint32(0x38, CUTOFF, true);
  view.setUint32(0x3c, start.get("minifat")!, true);
  view.setUint32(0x40, sectorsOf(mini.length * 4), true);
  view.setUint32(0x44, END, true);
  for (let index = 0; index < 109; index++) view.setUint32(0x4c + index * 4, index === 0 ? 0 : FREE, true);
  for (let index = 0; index < SECTOR / 4; index++)
    view.setUint32(SECTOR + index * 4, fat[index] ?? FREE, true);
  for (const runItem of runs) out.set(runItem.data, (start.get(runItem.key)! + 1) * SECTOR);
  const directory = (start.get("dir")! + 1) * SECTOR;
  const entry = (index: number, name: string, type: number, first: number, size: number) => {
    const at = directory + index * 128;
    out.set(utf16(name), at);
    view.setUint16(at + 0x40, (name.length + 1) * 2, true);
    view.setUint8(at + 0x42, type);
    view.setUint32(at + 0x74, first, true);
    view.setUint32(at + 0x78, size, true);
  };
  entry(0, "Root Entry", 5, start.get("ministream")!, miniStream.length);
  names.forEach((name, index) => {
    const first = miniStart.get(name) ?? start.get(name)!;
    entry(index + 1, name, 2, first, streams[name]!.length);
  });
  return out;
}

const FIELD_START = String.fromCharCode(0x13);
const FIELD_SEPARATOR = String.fromCharCode(0x14);
const FIELD_END = String.fromCharCode(0x15);
const CELL = String.fromCharCode(0x07);

function docFile({ encrypted = false } = {}) {
  const unicode = `Kapitola 1\rPříliš žluťoučký kůň ${FIELD_START} HYPERLINK "https://example.com/" ${FIELD_SEPARATOR}odkaz${FIELD_END} úpěl.\r`;
  const compressed = `Second piece\rCell A${CELL}Cell B${CELL}${CELL}`;
  const word = new Uint8Array(CUTOFF + 1024);
  const view = new DataView(word.buffer);
  view.setUint16(0, 0xa5ec, true);
  view.setUint16(2, 0xc1, true);
  view.setUint16(0x0a, 0x0200 | (encrypted ? 0x0100 : 0), true);
  view.setUint32(0x4c, unicode.length + compressed.length, true);
  word.set(utf16(unicode), 0x800);
  word.set(latin1(compressed), 0x1000);
  const clx = new Uint8Array(5 + 3 * 4 + 2 * 8);
  const clxView = new DataView(clx.buffer);
  clx[0] = 2;
  clxView.setUint32(1, 3 * 4 + 2 * 8, true);
  clxView.setUint32(5, 0, true);
  clxView.setUint32(9, unicode.length, true);
  clxView.setUint32(13, unicode.length + compressed.length, true);
  clxView.setUint32(17 + 2, 0x800, true);
  clxView.setUint32(25 + 2, (0x1000 * 2) | 0x40000000, true);
  view.setUint32(0x1a2, 0, true);
  view.setUint32(0x1a6, clx.length, true);

  const title = "Žluťoučký kůň";
  const summary = new Uint8Array(160);
  const summaryView = new DataView(summary.buffer);
  summaryView.setUint32(44, 48, true);
  summaryView.setUint32(48 + 4, 1, true);
  summaryView.setUint32(48 + 8, 2, true);
  summaryView.setUint32(48 + 12, 16, true);
  summaryView.setUint32(48 + 16, 31, true);
  summaryView.setUint32(48 + 20, title.length + 1, true);
  summary.set(utf16(title), 48 + 24);

  return compoundFile({
    WordDocument: word,
    "1Table": clx,
    [`${String.fromCharCode(5)}SummaryInformation`]: summary,
  });
}

describe("Word format detection", () => {
  it("tells a .docx from other ZIPs by its word/document.xml entry, whatever the name", async () => {
    expect(await detectFormat(new Blob([docxFile()]), "download.bin")).toBe("docx");
    expect(await detectFormat(new Blob([zipSync({ "a.txt": strToU8("x") })]), "pages.bin")).toBe("zip");
  });

  it("recognises ODT by its mimetype entry, RTF by {\\rtf and .doc by the compound file magic", async () => {
    expect(await detectFormat(new Blob([odtFile()]), "x.bin")).toBe("odt");
    expect(await detectFormat(new Blob([RTF]), "x.bin")).toBe("rtf");
    expect(await detectFormat(new Blob([docFile()]), "x.bin")).toBe("doc");
  });
});

describe("DOCX", () => {
  it("reads title, author and language from the package", async () => {
    const book = await open(docxFile(), "zprava.docx");
    expect([book.format, book.title, book.author, book.language]).toEqual([
      "docx",
      "Výroční zpráva",
      "Jana Nováková",
      "cs-CZ",
    ]);
  });

  it("splits chapters at headings and nests the TOC, keeping the Title paragraph out of it", async () => {
    const book = await open(docxFile(), "zprava.docx");
    expect(book.chapters.map((chapter) => chapter.title)).toEqual([
      "Výroční zpráva",
      "První kapitola",
      "Podkapitola",
      "Druhá kapitola",
    ]);
    expect(outline(book.toc)).toEqual([
      "Výroční zpráva",
      ["První kapitola", ["Podkapitola"]],
      "Druhá kapitola",
    ]);
    expect(book.chapters[0]!.html).toContain('<h1 class="pt-doc-title"');
  });

  it("keeps character formatting, lists, tables, links and images", async () => {
    const html = (await open(docxFile(), "zprava.docx")).chapters.map((chapter) => chapter.html).join("");
    for (const fragment of [
      "<strong>tučně</strong>",
      "<em>kurzíva</em>",
      "<u>podtrženo</u>",
      "<s>škrtnuto</s>",
      "<sup>2</sup>",
      "<ul><li>Jablko</li><li>Hruška</li></ul>",
      "<td><p>Buňka A</p></td>",
      'href="https://example.com/" target="_blank"',
      'alt="Obrázek"',
    ])
      expect(html).toContain(fragment);
    expect(html).toMatch(/<img [^>]*src="blob:test\/\d+"/);
  });

  it("links footnotes across chapters and lists them as notes", async () => {
    const book = await open(docxFile(), "zprava.docx");
    const last = book.chapters.length - 1;
    expect(book.chapters[1]!.html).toMatch(
      new RegExp(`<a href="#c${last}-footnote-1"[^>]*data-unit="${last}"`),
    );
    expect(book.chapters[last]!.html).toContain('<ol class="pt-doc-notes">');
    expect(book.chapters[last]!.text).toContain("Text poznámky.");
  });
});

describe("DOCX formulas", () => {
  it("shows an equation in its place in the sentence, with no notice", async () => {
    const book = await docxBook(
      `<w:p>${wordRun("kde ")}${math(mathRun("v"))}${wordRun(" je rychlost")}</w:p>`,
    );
    expect(book.chapters[0]!.html).toBe("<p>kde <math><mi>v</mi></math> je rychlost</p>");
    expect(book.notice).toBeUndefined();
  });

  it("shows an equation on its own line as a block and one in a footnote", async () => {
    const book = await docxBook(
      `<w:p><m:oMathPara ${M}>${math(mathRun("x=2,5"))}</m:oMathPara><w:r><w:footnoteReference w:id="1"/></w:r></w:p>`,
      math(mathRun("y")),
    );
    const { html } = book.chapters[0]!;
    expect(html).toContain('<math display="block"><mi>x</mi><mo>=</mo><mn>2,5</mn></math>');
    expect(html).toMatch(/pt-doc-notes.*<math><mi>y<\/mi><\/math>/);
  });

  it("keeps fractions, powers, indexes and roots apart", async () => {
    const part = (name: string, text: string) => `<m:${name}>${mathRun(text)}</m:${name}>`;
    const row = (text: string) => `<mrow><mi>${text}</mi></mrow>`;
    const a = row("a");
    const b = row("b");
    const c = row("c");
    const cases = [
      [`<m:f>${part("num", "a")}${part("den", "b")}</m:f>`, `<mfrac>${a}${b}</mfrac>`],
      [
        `<m:f><m:fPr><m:type m:val="lin"/></m:fPr>${part("num", "a")}${part("den", "b")}</m:f>`,
        `<mrow>${a}<mo>/</mo>${b}</mrow>`,
      ],
      [`<m:sSup>${part("e", "a")}${part("sup", "b")}</m:sSup>`, `<msup>${a}${b}</msup>`],
      [`<m:sSub>${part("e", "a")}${part("sub", "b")}</m:sSub>`, `<msub>${a}${b}</msub>`],
      [
        `<m:sSubSup>${part("e", "a")}${part("sub", "b")}${part("sup", "c")}</m:sSubSup>`,
        `<msubsup>${a}${b}${c}</msubsup>`,
      ],
      [`<m:rad><m:deg/>${part("e", "a")}</m:rad>`, `<msqrt>${a}</msqrt>`],
      [`<m:rad>${part("deg", "b")}${part("e", "a")}</m:rad>`, `<mroot>${a}${b}</mroot>`],
    ];
    for (const [word, expected] of cases) expect(await formulaHtml(word!)).toBe(expected);
  });

  it("keeps sums, brackets, functions, accents, matrices and equation systems", async () => {
    const part = (name: string, text: string) => `<m:${name}>${mathRun(text)}</m:${name}>`;
    const cases = [
      [
        `<m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr>${part("sub", "i")}${part("sup", "n")}${part("e", "a")}</m:nary>`,
        "<munderover><mo>∑</mo><mrow><mi>i</mi></mrow><mrow><mi>n</mi></mrow></munderover><mrow><mi>a</mi></mrow>",
      ],
      [
        `<m:nary>${part("sub", "a")}${part("sup", "b")}${part("e", "x")}</m:nary>`,
        "<msubsup><mo>∫</mo><mrow><mi>a</mi></mrow><mrow><mi>b</mi></mrow></msubsup><mrow><mi>x</mi></mrow>",
      ],
      [
        `<m:d>${part("e", "a")}${part("e", "b")}</m:d>`,
        "<mrow><mo>(</mo><mrow><mi>a</mi></mrow><mo>|</mo><mrow><mi>b</mi></mrow><mo>)</mo></mrow>",
      ],
      [
        `<m:d><m:dPr><m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr>${part("e", "a")}</m:d>`,
        "<mrow><mo>{</mo><mrow><mi>a</mi></mrow></mrow>",
      ],
      [
        `<m:func><m:fName>${mathRun("sin", '<m:sty m:val="p"/>')}</m:fName>${part("e", "x")}</m:func>`,
        '<mrow><mi mathvariant="normal">sin</mi></mrow><mtext>&nbsp;</mtext><mrow><mi>x</mi></mrow>',
      ],
      [
        `<m:acc><m:accPr><m:chr m:val="${String.fromCharCode(0x20d7)}"/></m:accPr>${part("e", "v")}</m:acc>`,
        '<mover accent="true"><mrow><mi>v</mi></mrow><mo stretchy="false">→</mo></mover>',
      ],
      [
        `<m:m><m:mr>${part("e", "a")}${part("e", "b")}</m:mr></m:m>`,
        "<mtable><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr></mtable>",
      ],
      [
        `<m:eqArr>${part("e", "x&amp;=1")}</m:eqArr>`,
        "<mtable><mtr><mtd><mi>x</mi><mo>=</mo><mn>1</mn></mtd></mtr></mtable>",
      ],
    ];
    for (const [word, expected] of cases) expect(await formulaHtml(word!)).toBe(expected);
  });

  it("keeps limits, bars, braces, left indexes and plain text", async () => {
    const part = (name: string, text: string) => `<m:${name}>${mathRun(text)}</m:${name}>`;
    const row = (text: string) => `<mrow><mi>${text}</mi></mrow>`;
    const cases = [
      [
        `<m:limLow>${part("e", "a")}${part("lim", "b")}</m:limLow>`,
        `<munder>${row("a")}${row("b")}</munder>`,
      ],
      [`<m:limUpp>${part("e", "a")}${part("lim", "b")}</m:limUpp>`, `<mover>${row("a")}${row("b")}</mover>`],
      [
        `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr>${part("e", "a")}</m:bar>`,
        `<mover>${row("a")}<mo>${String.fromCharCode(0xaf)}</mo></mover>`,
      ],
      [`<m:groupChr>${part("e", "a")}</m:groupChr>`, `<munder>${row("a")}<mo>⏟</mo></munder>`],
      [
        `<m:sPre>${part("sub", "b")}${part("sup", "c")}${part("e", "a")}</m:sPre>`,
        `<msubsup><mrow></mrow>${row("b")}${row("c")}</msubsup>${row("a")}`,
      ],
      [
        `<m:f><m:fPr><m:type m:val="noBar"/></m:fPr>${part("num", "a")}${part("den", "b")}</m:f>`,
        `<mfrac linethickness="0">${row("a")}${row("b")}</mfrac>`,
      ],
      [mathRun("pro x", "<m:nor/>"), "<mtext>pro&nbsp;x</mtext>"],
    ];
    for (const [word, expected] of cases) expect(await formulaHtml(word!)).toBe(expected);
  });

  it("keeps the text of a formula part it does not know", async () => {
    expect(await formulaHtml(`<m:novinka><m:e>${mathRun("q")}</m:e></m:novinka>`)).toBe("<mi>q</mi>");
  });

  it("says that an equation of the old editor cannot be shown", async () => {
    const book = await docxBook(
      `<w:p>${wordRun("kde ")}<w:r><w:object><o:OLEObject xmlns:o="urn:schemas-microsoft-com:office:office" Type="Embed" ProgID="Equation.3"/></w:object></w:r></w:p>`,
    );
    expect(book.notice).toMatch(/formulas in this file cannot be shown/);
  });

  it("gives no notice to a document without formulas", async () => {
    expect((await open(docxFile(), "zprava.docx")).notice).toBeUndefined();
  });
});

describe("ODT formulas", () => {
  it("shows the MathML of a formula without its source notation, with no notice", async () => {
    const book = await odtWithFormula({
      "Object 1/content.xml":
        '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><semantics><mfrac><mi>s</mi><mi>t</mi></mfrac><annotation encoding="StarMath 5.0">s over t</annotation></semantics></math>',
    });
    expect(book.chapters[0]!.html).toBe(
      '<p>kde <math display="block"><mfrac><mi>s</mi><mi>t</mi></mfrac></math> je rychlost</p>',
    );
    expect(book.notice).toBeUndefined();
  });

  it("reads formulas whose MathML names carry a prefix", async () => {
    const book = await odtWithFormula({
      "Object 1/content.xml":
        '<math:math xmlns:math="http://www.w3.org/1998/Math/MathML"><math:mo math:stretchy="false">v</math:mo></math:math>',
    });
    expect(book.chapters[0]!.html).toBe('<p>kde <math><mo stretchy="false">v</mo></math> je rychlost</p>');
  });

  it("says that a formula cannot be shown when its MathML is empty or absent", async () => {
    const empty = await odtWithFormula({
      "Object 1/content.xml": '<math xmlns="http://www.w3.org/1998/Math/MathML"/>',
    });
    const absent = await odtWithFormula({
      "META-INF/manifest.xml":
        '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="Object 1/" manifest:media-type="application/vnd.oasis.opendocument.formula"/></manifest:manifest>',
    });
    for (const book of [empty, absent]) {
      expect(book.chapters[0]!.text).toBe("kde  je rychlost");
      expect(book.notice).toMatch(/formulas in this file cannot be shown/);
    }
  });

  it("gives no notice to a document without formulas or with another kind of object", async () => {
    expect((await open(odtFile(), "zprava.odt")).notice).toBeUndefined();
    const chart = await odtWithFormula({
      "Object 1/content.xml": `<office:document-content ${ODT_NS}/>`,
    });
    expect(chart.notice).toBeUndefined();
  });
});

describe("ODT", () => {
  it("reads metadata, headings and the Title style", async () => {
    const book = await open(odtFile(), "zprava.odt");
    expect([book.format, book.title, book.author, book.language]).toEqual([
      "odt",
      "Výroční zpráva ODT",
      "Eva Svobodová",
      "cs-CZ",
    ]);
    expect(outline(book.toc)).toEqual([
      "Výroční zpráva ODT",
      ["První kapitola", ["Podkapitola"]],
      "Druhá kapitola",
    ]);
    expect(book.chapters[0]!.html).toBe('<h1 class="pt-doc-title">Výroční zpráva</h1>');
  });

  it("keeps automatic text styles, numbered lists, spans, spaces, images and notes", async () => {
    const book = await open(odtFile(), "zprava.odt");
    const html = book.chapters.map((chapter) => chapter.html).join("");
    for (const fragment of [
      "<strong>tučně</strong>",
      "<em>kurzíva</em>",
      "m<sup>2</sup>",
      "<ol><li>Jedna</li><li>Dvě</li></ol>",
      '<td colspan="2"><p>B1</p></td>',
      'alt="Obrázek"',
      'href="https://example.com/" target="_blank"',
    ])
      expect(html).toContain(fragment);
    expect(book.chapters[3]!.text).toContain(`Konec ${String.fromCharCode(160).repeat(2)}textu.`);
    expect(book.chapters[1]!.html).toMatch(/<a href="#c3-note-1"[^>]*data-unit="3"/);
    expect(book.chapters[3]!.text).toContain("Poznámka pod čarou.");
  });

  it("keeps the title and description of a picture on the picture and out of the text", async () => {
    const book = await odtBook(
      `<text:p>Před <draw:frame>${odtImage("a.png")}<svg:title>Obrázek 1</svg:title><svg:desc>Mapa okolí</svg:desc></draw:frame>po</text:p><draw:frame>${odtImage("a.png")}<svg:title/><svg:desc>Plán města</svg:desc></draw:frame>`,
      "",
      ["Pictures/a.png"],
    );
    expect(book.chapters[0]!.text).toBe("Před po");
    expect(book.chapters[0]!.html).toContain('alt="Obrázek 1: Mapa okolí"');
    expect(book.chapters[0]!.html).toContain('alt="Plán města"');
  });

  it("keeps the title field of the document, which shares its name with a picture title", async () => {
    expect(await odtHtml("<text:p>Kniha <text:title>Babička</text:title></text:p>")).toBe(
      "<p>Kniha Babička</p>",
    );
  });

  it("shows the first version of a picture that the browser can draw, once", async () => {
    const frame = (...paths: string[]) =>
      `<text:p><draw:frame>${paths.map(odtImage).join("")}</draw:frame></text:p>`;
    const sources = (html: string) => html.match(/blob:test\/\d+/g);
    const pictures = ["Pictures/a.svg", "Pictures/b.png", "Pictures/c.wmf"];
    const [svg, png] = sources(await odtHtml(frame("a.svg") + frame("b.png"), pictures))!.map((url) =>
      Number(url.slice(10)),
    );
    expect(png! - svg!).toBe(1);
    const chosen = sources(
      await odtHtml(frame("a.svg", "b.png") + frame("c.wmf", "b.png") + frame("b.png", "a.svg"), pictures),
    )!.map((url) => Number(url.slice(10)));
    expect(chosen).toEqual([svg! + 2, png! + 2, png! + 2]);
  });

  it("keeps a text box in a frame with its caption and picture", async () => {
    const html = await odtHtml(
      `<text:p><draw:frame><draw:text-box><text:p><draw:frame>${odtImage("a.png")}<svg:title>Mapa</svg:title></draw:frame>Popisek</text:p></draw:text-box><svg:title>Rámec</svg:title></draw:frame></text:p>`,
      ["Pictures/a.png"],
    );
    expect(html).toMatch(/^<p><img [^>]*alt="Mapa"[^>]*>Popisek<\/p>$/);
  });

  it("makes chapters of headings that are alone in their list items, at every list level", async () => {
    const book = await odtBook(
      [
        odtList(odtItem(odtHeading(1, "První"))),
        "<text:p>Text.</text:p>",
        odtList(odtItem(odtNestedList(odtItem(odtHeading(2, "Oddíl"))))),
        odtList(odtItem(odtHeading(1, "Druhá") + odtNestedList(odtItem(odtHeading(2, "Pododdíl"))))),
        "<text:p>Konec.</text:p>",
      ].join(""),
    );
    expect(outline(book.toc)).toEqual([
      ["První", ["Oddíl"]],
      ["Druhá", ["Pododdíl"]],
    ]);
    expect(book.chapters.map((chapter) => chapter.html.replace(/ id="[^"]*"/g, ""))).toEqual([
      "<h1>První</h1><p>Text.</p>",
      "<h2>Oddíl</h2>",
      "<h1>Druhá</h1>",
      "<h2>Pododdíl</h2><p>Konec.</p>",
    ]);
  });

  it("closes the list around a heading and keeps the other items", async () => {
    const book = await odtBook(
      odtList(
        odtItem("<text:p>Jedna</text:p>"),
        odtItem(odtHeading(1, "Kapitola")),
        odtItem("<text:p>Dvě</text:p>"),
      ),
    );
    expect(book.chapters.map((chapter) => chapter.html.replace(/ id="[^"]*"/g, ""))).toEqual([
      "<ol><li>Jedna</li></ol>",
      "<h1>Kapitola</h1><ol><li>Dvě</li></ol>",
    ]);
  });

  it("leaves an item with a heading and more content in its list", async () => {
    const html = await odtHtml(
      odtList(
        odtItem(`${odtHeading(1, "Kapitola")}<text:p>Text.</text:p>`),
        odtItem("<text:p>Jablko</text:p>" + odtNestedList(odtItem("<text:p>Hruška</text:p>"))),
      ),
    );
    expect(html.replace(/ id="[^"]*"/g, "")).toContain(
      "<ol><li><h1>Kapitola</h1><p>Text.</p></li><li><p>Jablko</p><ol><li>Hruška</li></ol></li></ol>",
    );
  });

  it("keeps a picture that stands alone in a heading of a list", async () => {
    const html = await odtHtml(
      odtList(odtItem(odtHeading(1, `<draw:frame>${odtImage("a.png")}</draw:frame>`))),
      ["Pictures/a.png"],
    );
    expect(html).toMatch(/^<p><img [^>]*><\/p>$/);
  });

  it("names the first author, and the last editor only when no author is stored", async () => {
    const editor = "<dc:creator>Petr Opravil</dc:creator>";
    const author = "<meta:initial-creator>Eva Svobodová</meta:initial-creator>";
    expect((await odtBook("<text:p>Text</text:p>", editor + author)).author).toBe("Eva Svobodová");
    expect((await odtBook("<text:p>Text</text:p>", editor)).author).toBe("Petr Opravil");
  });
});

describe("RTF", () => {
  it("decodes Windows-1250 escapes and \\u escapes into Czech letters", () => {
    const { html, title, author, language } = parseRtf(RTF);
    expect([title, author, language]).toEqual(["Zkušební dokument", "Jiří Novák", "cs"]);
    expect(html).toContain("Příliš žluťoučký kůň úpěl <strong>ďábelské</strong>");
    expect(html).toContain("Unicode řž konec");
  });

  it("keeps character formatting, bullets, tables and links and skips pictures", () => {
    const { html } = parseRtf(RTF);
    for (const fragment of [
      "<em>kódy</em>",
      "<u>podtrženo</u>",
      "<s>pryč</s>",
      "H<sub>2</sub>O",
      "x<sup>2</sup>",
      "<p>• Položka</p>",
      "<table><tr><td><p>A1</p></td><td><p>B1</p></td></tr><tr><td><p>A2</p></td><td><p>B2</p></td></tr></table>",
      '<a href="https://example.com/">odkaz</a>',
    ])
      expect(html).toContain(fragment);
    expect(html).not.toContain("89504e47");
  });

  it("builds chapters from heading styles and keeps footnotes as notes", async () => {
    const book = await open(latin1(RTF), "pokus.rtf");
    expect(book.format).toBe("rtf");
    expect(outline(book.toc)).toEqual([["První kapitola", ["Druhá část"]]]);
    expect(book.chapters[0]!.html).toMatch(/<a href="#c1-note-1"[^>]*data-unit="1"/);
    expect(book.chapters[1]!.text).toContain("Text poznámky.");
  });
});

describe("RTF notes and formulas", () => {
  const rtf = (body: string) => String.raw`{\rtf1\ansi\deff0 ${body}\par}`;

  it("keeps footnotes and endnotes with and without the mark that an older reader may skip them", () => {
    const plain = parseRtf(rtf(String.raw`Prvni{\footnote\pard Pod carou.} a{\footnote\ftnalt Na konci.}`));
    const marked = parseRtf(
      rtf(String.raw`Prvni{\*\footnote\pard Pod carou.} a{\*\footnote\ftnalt Na konci.}`),
    );
    expect(marked.html).toBe(
      '<p>Prvni<sup><a href="#note-1" id="note-ref-1">[1]</a></sup> a<sup><a href="#note-2" id="note-ref-2">[2]</a></sup></p><ol class="pt-doc-notes"><li id="note-1"><p>Pod carou.</p><p> <a href="#note-ref-1">↑</a></p></li><li id="note-2"><p>Na konci.</p><p> <a href="#note-ref-2">↑</a></p></li></ol>',
    );
    expect(plain.html).toBe(marked.html);
  });

  it("still skips other marked parts and notes in a header", () => {
    const { html } = parseRtf(rtf(String.raw`Text{\*\ftnsep cara}{\header Zahlavi{\*\footnote Skryta}}`));
    expect(html).toBe("<p>Text</p>");
  });

  it("says that a formula cannot be shown, and only then", async () => {
    const noticeOf = async (body: string) => (await open(latin1(rtf(body)), "vzorec.rtf")).notice;
    const missing = /formulas in this file cannot be shown/;
    expect(await noticeOf(String.raw`kde {\mmath{\*\moMath{\mr v}}} je`)).toMatch(missing);
    expect(await noticeOf(String.raw`kde {\object\objemb{\*\objclass Equation.3}} je`)).toMatch(missing);
    expect(await noticeOf(String.raw`kde {\object\objemb{\*\objclass Excel.Sheet.8}} je`)).toBeUndefined();
    expect(await noticeOf(String.raw`Text{\header {\*\moMath v}}`)).toBeUndefined();
    expect((await open(latin1(RTF), "pokus.rtf")).notice).toBeUndefined();
  });
});

describe("DOC", () => {
  it("reads the text through the piece table, hides field codes and keeps field results", () => {
    const { text, title } = readWordDocument(docFile(), "stary.doc");
    expect(title).toBe("Žluťoučký kůň");
    expect(text).toContain("Příliš žluťoučký kůň odkaz úpěl.");
    expect(text).not.toContain("HYPERLINK");
    expect(text).toContain("Second piece\n\nCell A\n\nCell B");
  });

  it("opens as a text book with a notice that formatting is lost", async () => {
    const book = await open(docFile(), "stary.doc");
    expect([book.format, book.title]).toEqual(["doc", "Žluťoučký kůň"]);
    expect(book.notice).toMatch(/only its text is shown/);
    expect(book.chapters[0]!.title).toBe("Kapitola 1");
  });

  it("refuses an encrypted document with a clear message", () => {
    expect(() => readWordDocument(docFile({ encrypted: true }), "tajne.doc")).toThrow(/password/);
  });

  it("turns Word control characters into paragraphs and spaces", () => {
    const raw = [
      "a",
      String.fromCharCode(0x0b),
      "b",
      String.fromCharCode(0x0d),
      "c",
      String.fromCharCode(0x1f),
      "d",
    ];
    expect(cleanWordText(raw.join(""))).toBe("a\nb\n\ncd");
  });
});
