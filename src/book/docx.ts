import { unzip, type Unzipped } from "fflate";
import { t } from "../i18n/translate.ts";
import { readDocxFormulas } from "./docxFormulas.ts";
import { DOCUMENT_TITLE_CLASS, documentBook } from "./htmlBook.ts";
import type { ReflowBook } from "./types.ts";

const DUBLIN_CORE = "http://purl.org/dc/elements/1.1/";
const WORDPROCESSING = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const CORE_PROPERTIES = "docProps/core.xml";
const STYLES = "word/styles.xml";

const STYLE_MAP = [
  `p[style-name='Title'] => h1.${DOCUMENT_TITLE_CLASS}:fresh`,
  "p[style-name='Subtitle'] => p.pt-doc-subtitle:fresh",
  "p[style-name='heading 7'] => h6:fresh",
  "p[style-name='heading 8'] => h6:fresh",
  "p[style-name='heading 9'] => h6:fresh",
  "p[style-name='Quote'] => blockquote > p:fresh",
  "p[style-name='Intense Quote'] => blockquote > p:fresh",
  "p[style-name='caption'] => p.pt-doc-caption:fresh",
  "u => u",
  "r[style-name='Emphasis'] => em",
];

const readZip = (data: Uint8Array, names: string[]) =>
  new Promise<Unzipped>((resolve, reject) =>
    unzip(data, { filter: (file) => names.includes(file.name) }, (error, entries) =>
      error ? reject(error) : resolve(entries),
    ),
  );

const parseXml = (bytes: Uint8Array | undefined) =>
  bytes ? new DOMParser().parseFromString(new TextDecoder().decode(bytes), "application/xml") : null;

const textOf = (doc: Document | null, namespace: string, name: string) =>
  doc?.getElementsByTagNameNS(namespace, name)[0]?.textContent?.trim() || "";

function defaultLanguage(styles: Document | null): string {
  const defaults = styles?.getElementsByTagNameNS(WORDPROCESSING, "docDefaults")[0];
  return (
    defaults?.getElementsByTagNameNS(WORDPROCESSING, "lang")[0]?.getAttributeNS(WORDPROCESSING, "val") ?? ""
  );
}

export async function openDocx(file: Blob, name: string): Promise<ReflowBook> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const parts = await readZip(bytes, [CORE_PROPERTIES, STYLES]);
  const core = parseXml(parts[CORE_PROPERTIES]);
  const styles = parseXml(parts[STYLES]);

  const formulas = await readDocxFormulas(bytes);

  const { default: mammoth } = await import("mammoth");
  const urls: string[] = [];
  const convertImage = mammoth.images.imgElement(async (image) => {
    const url = URL.createObjectURL(new Blob([await image.readAsArrayBuffer()], { type: image.contentType }));
    urls.push(url);
    return { src: url };
  });
  const { data } = formulas;
  const input = { arrayBuffer: data.buffer, buffer: data } as unknown as { arrayBuffer: ArrayBuffer };
  const { value } = await mammoth.convertToHtml(input, { styleMap: STYLE_MAP, convertImage });

  const html = formulas
    .restore(value)
    .replace(/<ol>(?=<li id="(?:footnote|endnote)-)/g, '<ol class="pt-doc-notes">');
  try {
    return documentBook(
      html,
      {
        format: "docx",
        title: textOf(core, DUBLIN_CORE, "title") || name.replace(/\.[^.]+$/, "") || "Untitled",
        author: textOf(core, DUBLIN_CORE, "creator"),
        language: textOf(core, DUBLIN_CORE, "language") || defaultLanguage(styles) || undefined,
        notice: formulas.missing ? t("word.formulaNotice") : undefined,
        urls,
      },
      t("word.empty"),
    );
  } catch (error) {
    for (const url of urls) URL.revokeObjectURL(url);
    throw error;
  }
}
