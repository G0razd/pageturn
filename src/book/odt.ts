import { t } from "../i18n/translate.ts";
import { BookError } from "./bookError.ts";
import { imageTypeOf } from "./comic.ts";
import { documentFormula } from "./formulas.ts";
import { DOCUMENT_TITLE_CLASS, documentBook } from "./htmlBook.ts";
import type { ReflowBook } from "./types.ts";
import { unzipFile } from "./zip.ts";

const NS = {
  office: "urn:oasis:names:tc:opendocument:xmlns:office:1.0",
  text: "urn:oasis:names:tc:opendocument:xmlns:text:1.0",
  style: "urn:oasis:names:tc:opendocument:xmlns:style:1.0",
  fo: "urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0",
  table: "urn:oasis:names:tc:opendocument:xmlns:table:1.0",
  draw: "urn:oasis:names:tc:opendocument:xmlns:drawing:1.0",
  svg: "urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0",
  xlink: "http://www.w3.org/1999/xlink",
  dc: "http://purl.org/dc/elements/1.1/",
  meta: "urn:oasis:names:tc:opendocument:xmlns:meta:1.0",
  manifest: "urn:oasis:names:tc:opendocument:xmlns:manifest:1.0",
};

const SKIPPED_BLOCKS = new Set([
  "table-of-content",
  "alphabetical-index",
  "illustration-index",
  "table-index",
  "object-index",
  "user-index",
  "bibliography",
  "sequence-decls",
  "variable-decls",
  "user-field-decls",
  "tracked-changes",
  "forms",
]);
const SKIPPED_INLINE = new Set(["annotation", "annotation-end", "change-start", "change-end", "change"]);

interface TextStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  position?: "sup" | "sub";
}

interface StyleEntry extends TextStyle {
  names: string[];
  parent?: string;
}

type ListKind = "ol" | "ul";

const is = (node: Node, namespace: string, name: string) =>
  node.nodeType === Node.ELEMENT_NODE &&
  (node as Element).namespaceURI === namespace &&
  (node as Element).localName === name;

const isDescription = (node: Node) => is(node, NS.svg, "title") || is(node, NS.svg, "desc");

const holdsOnlyHeadings = (item: Element): boolean =>
  item.children.length > 0 &&
  Array.from(item.children).every(
    (child) =>
      is(child, NS.text, "h") ||
      (is(child, NS.text, "list") &&
        child.children.length > 0 &&
        Array.from(child.children).every(holdsOnlyHeadings)),
  );

const attr = (element: Element, namespace: string, name: string) => element.getAttributeNS(namespace, name);

const parseXml = (bytes: Uint8Array | undefined) =>
  bytes ? new DOMParser().parseFromString(new TextDecoder().decode(bytes), "application/xml") : null;

function textStyleOf(properties: Element | undefined): TextStyle {
  if (!properties) return {};
  const style: TextStyle = {};
  const weight = attr(properties, NS.fo, "font-weight");
  if (weight) style.bold = weight === "bold" || Number(weight) >= 600;
  const fontStyle = attr(properties, NS.fo, "font-style");
  if (fontStyle) style.italic = fontStyle !== "normal";
  const underline = attr(properties, NS.style, "text-underline-style");
  if (underline) style.underline = underline !== "none";
  const strike = attr(properties, NS.style, "text-line-through-style");
  if (strike) style.strike = strike !== "none";
  const position = attr(properties, NS.style, "text-position")?.trim().split(/\s+/)[0];
  if (position) {
    const shift = position === "super" ? 1 : position === "sub" ? -1 : parseFloat(position);
    style.position = shift > 0 ? "sup" : shift < 0 ? "sub" : undefined;
  }
  return style;
}

class StyleSheet {
  private styles = new Map<string, StyleEntry>();
  private lists = new Map<string, Map<number, ListKind>>();

  add(doc: Document | null) {
    if (!doc) return;
    for (const element of Array.from(doc.getElementsByTagNameNS(NS.style, "style"))) {
      const name = attr(element, NS.style, "name");
      if (!name) continue;
      const properties = element.getElementsByTagNameNS(NS.style, "text-properties")[0];
      this.styles.set(`${attr(element, NS.style, "family")}:${name}`, {
        ...textStyleOf(properties),
        names: [name, attr(element, NS.style, "display-name") ?? ""],
        parent: attr(element, NS.style, "parent-style-name") ?? undefined,
      });
    }
    for (const element of Array.from(doc.getElementsByTagNameNS(NS.text, "list-style"))) {
      const levels = new Map<number, ListKind>();
      for (const level of Array.from(element.children)) {
        const number = Number(attr(level, NS.text, "level") ?? 1);
        if (level.localName === "list-level-style-number") levels.set(number, "ol");
        else if (level.localName === "list-level-style-bullet") levels.set(number, "ul");
      }
      this.lists.set(attr(element, NS.style, "name") ?? "", levels);
    }
  }

  private chain(family: string, name: string | null): StyleEntry[] {
    const chain: StyleEntry[] = [];
    let current = name;
    while (current && chain.length < 20) {
      const entry = this.styles.get(`${family}:${current}`);
      if (!entry) break;
      chain.push(entry);
      current = entry.parent ?? null;
    }
    return chain;
  }

  textStyle(family: string, name: string | null): TextStyle {
    const resolved: TextStyle = {};
    for (const entry of this.chain(family, name).reverse()) {
      for (const key of ["bold", "italic", "underline", "strike", "position"] as const) {
        if (key in entry) Object.assign(resolved, { [key]: entry[key] });
      }
    }
    return resolved;
  }

  derivesFrom(name: string | null, wanted: string): boolean {
    return this.chain("paragraph", name).some((entry) => entry.names.includes(wanted));
  }

  listKind(name: string | null, level: number): ListKind {
    return (name && this.lists.get(name)?.get(level)) || "ul";
  }
}

const FORMULA_TYPE = /^application\/(?:vnd\.oasis\.opendocument\.formula|vnd\.sun\.xml\.math)/;

const objectPath = (href: string) => href.replace(/^\.\//, "").replace(/\/$/, "");

class Formulas {
  missing = false;

  private readonly entries: Record<string, Uint8Array>;
  private readonly declared: Set<string>;

  constructor(entries: Record<string, Uint8Array>) {
    this.entries = entries;
    const files = parseXml(entries["META-INF/manifest.xml"])?.getElementsByTagNameNS(
      NS.manifest,
      "file-entry",
    );
    this.declared = new Set(
      Array.from(files ?? [])
        .filter((file) => FORMULA_TYPE.test(attr(file, NS.manifest, "media-type") ?? ""))
        .map((file) => objectPath(attr(file, NS.manifest, "full-path") ?? "")),
    );
  }

  read(object: Element): Node | null {
    const path = objectPath(attr(object, NS.xlink, "href") ?? "");
    const root =
      Array.from(object.children).find((child) => child.localName === "math") ??
      parseXml(this.entries[`${path}/content.xml`])?.documentElement;
    const formula = documentFormula(root);
    if (!formula && (root?.localName === "math" || this.declared.has(path))) this.missing = true;
    return formula;
  }
}

interface Note {
  id: string;
  body: Element;
}

class OdtRenderer {
  readonly notes: Note[] = [];

  private readonly styles: StyleSheet;
  private readonly images: Map<string, string>;
  private readonly formulas: Formulas;

  constructor(styles: StyleSheet, images: Map<string, string>, formulas: Formulas) {
    this.styles = styles;
    this.images = images;
    this.formulas = formulas;
  }

  blocks(parent: Element, out: Node, listStyle: string | null = null, listLevel = 0) {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const element = child as Element;
      if (SKIPPED_BLOCKS.has(element.localName)) continue;
      if (is(element, NS.text, "p")) this.paragraph(element, out);
      else if (is(element, NS.text, "h")) this.heading(element, out);
      else if (is(element, NS.text, "list")) this.list(element, out, listStyle, listLevel + 1);
      else if (is(element, NS.table, "table")) this.table(element, out);
      else if (is(element, NS.draw, "frame")) {
        const holder = document.createElement("p");
        this.inline(element, holder, {});
        if (holder.childNodes.length) out.appendChild(holder);
      } else this.blocks(element, out, listStyle, listLevel);
    }
  }

  private paragraph(element: Element, out: Node) {
    const styleName = attr(element, NS.text, "style-name");
    const tag = this.styles.derivesFrom(styleName, "Title")
      ? "h1"
      : this.styles.derivesFrom(styleName, "Quotations")
        ? "blockquote"
        : "p";
    const block = document.createElement(tag);
    if (tag === "h1") block.className = DOCUMENT_TITLE_CLASS;
    else if (this.styles.derivesFrom(styleName, "Subtitle")) block.className = "pt-doc-subtitle";
    this.inline(element, block, this.styles.textStyle("paragraph", styleName));
    if (block.textContent?.trim() || block.querySelector("img")) out.appendChild(block);
  }

  private heading(element: Element, out: Node) {
    const level = Math.min(6, Math.max(1, Number(attr(element, NS.text, "outline-level") ?? 1) || 1));
    const block = document.createElement(`h${level}`);
    this.inline(element, block, {});
    if (block.textContent?.trim()) out.appendChild(block);
    else if (block.querySelector("img")) {
      const holder = document.createElement("p");
      holder.append(...Array.from(block.childNodes));
      out.appendChild(holder);
    }
  }

  private list(element: Element, out: Node, inherited: string | null, level: number) {
    const styleName = attr(element, NS.text, "style-name") ?? inherited;
    const kind = this.styles.listKind(styleName, level);
    let list = document.createElement(kind);
    const closeList = () => {
      if (list.childNodes.length) out.appendChild(list);
      list = document.createElement(kind);
    };
    for (const item of Array.from(element.children)) {
      if (!is(item, NS.text, "list-item") && !is(item, NS.text, "list-header")) continue;
      if (holdsOnlyHeadings(item)) {
        closeList();
        this.blocks(item, out, styleName, level);
        continue;
      }
      const li = document.createElement("li");
      const paragraphs = Array.from(item.children).filter(
        (child) => is(child, NS.text, "p") || is(child, NS.text, "h"),
      );
      if (paragraphs.length === 1 && item.children.length === 1) {
        this.inline(
          paragraphs[0]!,
          li,
          this.styles.textStyle("paragraph", attr(paragraphs[0]!, NS.text, "style-name")),
        );
      } else this.blocks(item, li, styleName, level);
      list.appendChild(li);
    }
    closeList();
  }

  private table(element: Element, out: Node) {
    const table = document.createElement("table");
    const rows = (parent: Element, header: boolean) => {
      for (const child of Array.from(parent.children)) {
        if (is(child, NS.table, "table-header-rows")) rows(child, true);
        else if (is(child, NS.table, "table-rows") || is(child, NS.table, "table-row-group"))
          rows(child, header);
        else if (is(child, NS.table, "table-row")) {
          const row = document.createElement("tr");
          for (const cell of Array.from(child.children)) {
            if (!is(cell, NS.table, "table-cell")) continue;
            const td = document.createElement(header ? "th" : "td");
            const columns = attr(cell, NS.table, "number-columns-spanned");
            const spannedRows = attr(cell, NS.table, "number-rows-spanned");
            if (columns && columns !== "1") td.colSpan = Number(columns);
            if (spannedRows && spannedRows !== "1") td.rowSpan = Number(spannedRows);
            this.blocks(cell, td);
            row.appendChild(td);
          }
          table.appendChild(row);
        }
      }
    };
    rows(element, false);
    if (table.rows.length) out.appendChild(table);
  }

  private inline(parent: Element, out: Node, style: TextStyle) {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        out.appendChild(styled(document.createTextNode(child.nodeValue ?? ""), style));
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const element = child as Element;
      if (is(element, NS.draw, "object")) {
        const formula = this.formulas.read(element);
        if (formula) {
          out.appendChild(formula);
          return;
        }
        continue;
      }
      if (SKIPPED_INLINE.has(element.localName) || isDescription(element)) continue;
      if (is(element, NS.text, "span")) {
        const own = this.styles.textStyle("text", attr(element, NS.text, "style-name"));
        this.inline(element, out, { ...style, ...own });
      } else if (is(element, NS.text, "s")) {
        const count = Number(attr(element, NS.text, "c") ?? 1) || 1;
        out.appendChild(document.createTextNode(" " + String.fromCharCode(160).repeat(count - 1)));
      } else if (is(element, NS.text, "tab")) out.appendChild(document.createTextNode(" "));
      else if (is(element, NS.text, "line-break")) out.appendChild(document.createElement("br"));
      else if (is(element, NS.text, "a")) {
        const link = document.createElement("a");
        const href = attr(element, NS.xlink, "href");
        if (href) link.setAttribute("href", href);
        this.inline(element, link, style);
        out.appendChild(link);
      } else if (is(element, NS.text, "bookmark") || is(element, NS.text, "bookmark-start")) {
        const anchor = document.createElement("span");
        anchor.id = attr(element, NS.text, "name") ?? "";
        if (anchor.id) out.appendChild(anchor);
      } else if (is(element, NS.text, "note")) this.noteReference(element, out);
      else if (is(element, NS.draw, "image")) this.image(element, parent, out);
      else if (is(element, NS.text, "p") || is(element, NS.text, "h")) {
        if (out.childNodes.length) out.appendChild(document.createElement("br"));
        this.inline(element, out, style);
      } else this.inline(element, out, style);
    }
  }

  private noteReference(element: Element, out: Node) {
    const body = Array.from(element.children).find((child) => is(child, NS.text, "note-body"));
    if (!body) return;
    const id = String(this.notes.length + 1);
    this.notes.push({ id, body });
    const citation = Array.from(element.children).find((child) => is(child, NS.text, "note-citation"));
    const sup = document.createElement("sup");
    const link = document.createElement("a");
    link.setAttribute("href", `#note-${id}`);
    link.id = `note-ref-${id}`;
    link.textContent = `[${citation?.textContent?.trim() || id}]`;
    sup.appendChild(link);
    out.appendChild(sup);
  }

  private image(element: Element, frame: Element, out: Node) {
    const sourceOf = (child: Element) => this.images.get(attr(child, NS.xlink, "href") ?? "");
    const shown = Array.from(frame.children).find((child) => is(child, NS.draw, "image") && sourceOf(child));
    const src = sourceOf(element);
    if (!src || element !== shown) return;
    const image = document.createElement("img");
    image.src = src;
    image.alt = Array.from(frame.children)
      .filter(isDescription)
      .map((child) => child.textContent?.trim())
      .filter(Boolean)
      .join(": ");
    out.appendChild(image);
  }

  notesList(): HTMLElement | null {
    if (!this.notes.length) return null;
    const list = document.createElement("ol");
    list.className = "pt-doc-notes";
    for (let index = 0; index < this.notes.length; index++) {
      const { id, body } = this.notes[index]!;
      const item = document.createElement("li");
      item.id = `note-${id}`;
      this.blocks(body, item);
      const back = document.createElement("a");
      back.setAttribute("href", `#note-ref-${id}`);
      back.textContent = "↑";
      const holder =
        item.lastElementChild?.tagName === "P"
          ? item.lastElementChild
          : item.appendChild(document.createElement("p"));
      holder.append(" ", back);
      list.appendChild(item);
    }
    return list;
  }
}

function styled(node: Node, style: TextStyle): Node {
  let result = node;
  const wrap = (tag: string) => {
    const element = document.createElement(tag);
    element.appendChild(result);
    result = element;
  };
  if (style.position) wrap(style.position);
  if (style.strike) wrap("s");
  if (style.underline) wrap("u");
  if (style.italic) wrap("em");
  if (style.bold) wrap("strong");
  return result;
}

function defaultLanguage(styles: Document | null): string {
  for (const element of Array.from(styles?.getElementsByTagNameNS(NS.style, "default-style") ?? [])) {
    const properties = element.getElementsByTagNameNS(NS.style, "text-properties")[0];
    const language = properties && attr(properties, NS.fo, "language");
    if (language && language !== "none") {
      const country = attr(properties, NS.fo, "country");
      return country && country !== "none" ? `${language}-${country}` : language;
    }
  }
  return "";
}

const metaText = (meta: Document | null, namespace: string, name: string) =>
  meta?.getElementsByTagNameNS(namespace, name)[0]?.textContent?.trim() || "";

export async function openOdt(file: Blob, name: string): Promise<ReflowBook> {
  const entries = await unzipFile(file);
  const content = parseXml(entries["content.xml"]);
  const officeText = content?.getElementsByTagNameNS(NS.office, "text")[0];
  if (!content || !officeText) throw new BookError(t("word.empty"));
  const stylesDoc = parseXml(entries["styles.xml"]);
  const meta = parseXml(entries["meta.xml"]);

  const sheet = new StyleSheet();
  sheet.add(stylesDoc);
  sheet.add(content);
  const urls: string[] = [];
  const images = new Map<string, string>();
  for (const [path, bytes] of Object.entries(entries)) {
    const type = imageTypeOf(path);
    if (!type || path.endsWith("/")) continue;
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    urls.push(url);
    images.set(path, url);
  }

  const formulas = new Formulas(entries);
  const renderer = new OdtRenderer(sheet, images, formulas);
  const body = document.createElement("div");
  renderer.blocks(officeText, body);
  const notes = renderer.notesList();
  if (notes) body.appendChild(notes);

  try {
    return documentBook(
      body.innerHTML,
      {
        format: "odt",
        title: metaText(meta, NS.dc, "title") || name.replace(/\.[^.]+$/, "") || "Untitled",
        author: metaText(meta, NS.meta, "initial-creator") || metaText(meta, NS.dc, "creator"),
        language: metaText(meta, NS.dc, "language") || defaultLanguage(stylesDoc) || undefined,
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
