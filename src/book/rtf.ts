import { t } from "../i18n/translate.ts";
import { DOCUMENT_TITLE_CLASS, documentBook } from "./htmlBook.ts";
import { escapeHtml } from "./text.ts";
import type { ReflowBook } from "./types.ts";

type Destination =
  "body" | "skip" | "info" | "title" | "author" | "fonttbl" | "stylesheet" | "fldinst" | "listtext";

interface Field {
  instruction: string;
}

interface Sink {
  blocks: string[];
  paragraph: string;
  cell: string[];
  row: string[];
  rows: string[][];
}

interface State {
  destination: Destination;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  position: "sup" | "sub" | null;
  font: number;
  uc: number;
  style: number;
  outline: number | null;
  inTable: boolean;
  field: Field | null;
  linkOpen: boolean;
  sink: Sink;
}

const SKIPPED_DESTINATIONS = new Set([
  "colortbl",
  "pict",
  "object",
  "header",
  "headerl",
  "headerr",
  "headerf",
  "footer",
  "footerl",
  "footerr",
  "footerf",
  "listtable",
  "listoverridetable",
  "revtbl",
  "rsidtbl",
  "generator",
  "xmlnstbl",
  "themedata",
  "colorschememapping",
  "datastore",
  "latentstyles",
  "pgdsctbl",
  "filetbl",
  "shppict",
  "nonshppict",
  "annotation",
  "atnid",
  "atnauthor",
  "xe",
  "tc",
  "pn",
  "subject",
  "keywords",
  "operator",
  "company",
  "doccomm",
  "comment",
  "category",
  "manager",
  "hlinkbase",
  "userprops",
  "docvar",
  "upr",
]);

const STARRED_DESTINATIONS = new Set(["fldinst", "bkmkstart", "footnote"]);
const EQUATION_OBJECT = /^\\objclass\s+Equation\./;

const SYMBOLS: Record<string, string> = {
  emdash: "—",
  endash: "–",
  bullet: "•",
  lquote: "‘",
  rquote: "’",
  ldblquote: "“",
  rdblquote: "”",
  tab: " ",
  enspace: " ",
  emspace: " ",
  qmspace: " ",
};

const CHARSET_CODEPAGES: Record<number, number> = {
  0: 1252,
  77: 10000,
  128: 932,
  129: 949,
  134: 936,
  136: 950,
  161: 1253,
  162: 1254,
  163: 1258,
  177: 1255,
  178: 1256,
  186: 1257,
  204: 1251,
  222: 874,
  238: 1250,
};

const CODEPAGE_LABELS: Record<number, string> = {
  437: "ibm866",
  850: "windows-1252",
  874: "windows-874",
  932: "shift_jis",
  936: "gbk",
  949: "euc-kr",
  950: "big5",
  10000: "macintosh",
  65001: "utf-8",
};

const LANGUAGES: Record<number, string> = {
  1029: "cs",
  1051: "sk",
  1045: "pl",
  1038: "hu",
  1060: "sl",
  1050: "hr",
  1033: "en-US",
  2057: "en-GB",
  1031: "de",
  1036: "fr",
  1034: "es",
  3082: "es",
  1040: "it",
  1043: "nl",
  1046: "pt-BR",
  2070: "pt",
  1049: "ru",
  1058: "uk",
  1055: "tr",
  1041: "ja",
  1042: "ko",
  2052: "zh",
  1025: "ar",
  1081: "hi",
  1057: "id",
};

const SYMBOL_FONT_CHARSET = 2;
const BYTE_CHUNK = 8192;
const SYMBOL_BULLETS: Record<number, string> = { 0xb7: "•", 0xa7: "▪", 0xa8: "◦", 0x6f: "◦", 0x2d: "–" };

const labelOf = (codepage: number) => CODEPAGE_LABELS[codepage] ?? `windows-${codepage}`;

const newSink = (): Sink => ({ blocks: [], paragraph: "", cell: [], row: [], rows: [] });

const hasContent = (html: string) =>
  /<img|<span id=/.test(html) || html.replace(/<[^>]*>/g, "").trim() !== "";

class RtfParser {
  private index = 0;
  private state: State;
  private readonly stack: State[] = [];
  private readonly body = newSink();
  private readonly notes: string[] = [];
  private readonly fontCharsets = new Map<number, number>();
  private readonly fontCodepages = new Map<number, number>();
  private readonly styleNames = new Map<number, string>();
  private readonly decoders = new Map<string, TextDecoder>();
  private codepage = 1252;
  private defaultFont = 0;
  private skipChars = 0;
  private bytes: number[] = [];
  private bytesLabel = "";
  private pending = "";
  private pendingFormat = "";
  title = "";
  author = "";
  language = "";
  formulasMissing = false;

  private readonly source: string;

  constructor(source: string) {
    this.source = source;
    this.state = {
      destination: "body",
      bold: false,
      italic: false,
      underline: false,
      strike: false,
      position: null,
      font: 0,
      uc: 1,
      style: 0,
      outline: null,
      inTable: false,
      field: null,
      linkOpen: false,
      sink: this.body,
    };
  }

  parse(): string {
    const source = this.source;
    while (this.index < source.length) {
      const char = source[this.index]!;
      if (char === "{") {
        this.flushBytes();
        this.stack.push(this.state);
        this.state = { ...this.state };
        this.index++;
      } else if (char === "}") {
        this.flushBytes();
        this.closeGroup();
        this.index++;
      } else if (char === "\\") this.control();
      else {
        this.index++;
        if (char === "\r" || char === "\n") continue;
        const code = char.charCodeAt(0);
        if (this.consumeSkip()) continue;
        if (code >= 0x80) this.byte(code);
        else {
          this.flushBytes();
          this.text(char === "\t" ? " " : char);
        }
      }
    }
    this.flushBytes();
    this.endParagraph("par");
    this.closeTable(this.body);
    let html = this.body.blocks.join("");
    if (this.notes.length) {
      html += `<ol class="pt-doc-notes">${this.notes
        .map(
          (note, index) =>
            `<li id="note-${index + 1}">${note}<p> <a href="#note-ref-${index + 1}">↑</a></p></li>`,
        )
        .join("")}</ol>`;
    }
    return html;
  }

  private closeGroup() {
    const closing = this.state;
    const parent = this.stack.pop();
    if (!parent) return;
    if (closing.linkOpen && !parent.linkOpen) this.raw("</a>");
    this.state = parent;
    if (closing.sink !== parent.sink) {
      this.state = closing;
      this.endParagraph("par");
      this.closeTable(closing.sink);
      this.state = parent;
      this.notes.push(closing.sink.blocks.join(""));
    }
  }

  private consumeSkip(): boolean {
    if (this.skipChars <= 0) return false;
    this.skipChars--;
    return true;
  }

  private control() {
    const source = this.source;
    const next = source[this.index + 1] ?? "";
    if (!/[a-zA-Z]/.test(next)) {
      this.index += 2;
      if (next === "'") {
        const code = parseInt(source.slice(this.index, this.index + 2), 16);
        this.index += 2;
        if (this.consumeSkip() || Number.isNaN(code)) return;
        this.byte(code);
        return;
      }
      this.flushBytes();
      if (next === "*") {
        this.starred();
        return;
      }
      if (next === "\\" || next === "{" || next === "}") this.text(next);
      else if (next === "~") this.text(String.fromCharCode(160));
      else if (next === "_") this.text("-");
      else if (next === "\n" || next === "\r") this.endParagraph("par");
      return;
    }
    const match = /^([a-zA-Z]{1,32})(-?\d{1,10})? ?/.exec(source.slice(this.index + 1, this.index + 48))!;
    this.index += 1 + match[0].length;
    const word = match[1]!;
    const param = match[2] === undefined ? null : Number(match[2]);
    if (word === "bin") {
      this.index += param ?? 0;
      return;
    }
    if (word === "u") {
      this.flushBytes();
      if (param !== null) this.text(String.fromCharCode(param < 0 ? param + 65536 : param));
      this.skipChars = this.state.uc;
      return;
    }
    this.flushBytes();
    this.word(word, param);
  }

  private starred() {
    const match = /^\\([a-zA-Z]+)/.exec(this.source.slice(this.index, this.index + 40));
    const word = match?.[1] ?? "";
    if (STARRED_DESTINATIONS.has(word)) return;
    if (word === "moMath" && this.state.destination !== "skip") this.formulasMissing = true;
    if (word === "objclass" && EQUATION_OBJECT.test(this.source.slice(this.index, this.index + 40)))
      this.formulasMissing = true;
    this.state.destination = "skip";
  }

  private word(word: string, param: number | null) {
    const state = this.state;
    const on = param !== 0;
    if (state.destination === "skip") return;
    if (state.destination === "info") {
      if (word === "title" || word === "author") state.destination = word;
      return;
    }
    if (state.destination === "fonttbl") {
      if (word === "f" && param !== null) state.font = param;
      else if (word === "fcharset" && param !== null) this.fontCharsets.set(state.font, param);
      else if (word === "cpg" && param !== null) this.fontCodepages.set(state.font, param);
      return;
    }
    if (state.destination === "stylesheet") {
      if (word === "s" && param !== null) state.style = param;
      return;
    }
    if (SKIPPED_DESTINATIONS.has(word)) {
      state.destination = "skip";
      return;
    }
    switch (word) {
      case "fonttbl":
        state.destination = "fonttbl";
        return;
      case "stylesheet":
        state.destination = "stylesheet";
        return;
      case "info":
        state.destination = "info";
        return;
      case "fldinst":
        state.destination = "fldinst";
        return;
      case "listtext":
      case "pntext":
        state.destination = "listtext";
        return;
      case "bkmkstart":
        this.bookmark();
        state.destination = "skip";
        return;
      case "field":
        state.field = { instruction: "" };
        return;
      case "fldrslt":
        this.linkStart();
        return;
      case "footnote":
        this.footnote();
        return;
      case "ansicpg":
        if (param) this.codepage = param;
        return;
      case "mac":
        this.codepage = 10000;
        return;
      case "pc":
        this.codepage = 437;
        return;
      case "deff":
        this.defaultFont = param ?? 0;
        state.font = this.defaultFont;
        return;
      case "deflang":
        if (param !== null && !this.language) this.language = LANGUAGES[param] ?? "";
        return;
      case "f":
        state.font = param ?? 0;
        return;
      case "uc":
        state.uc = param ?? 1;
        return;
      case "b":
        state.bold = on;
        return;
      case "i":
        state.italic = on;
        return;
      case "strike":
      case "striked":
        state.strike = on;
        return;
      case "ulnone":
        state.underline = false;
        return;
      case "super":
        state.position = on ? "sup" : null;
        return;
      case "sub":
        state.position = on ? "sub" : null;
        return;
      case "nosupersub":
        state.position = null;
        return;
      case "plain":
        Object.assign(state, {
          bold: false,
          italic: false,
          underline: false,
          strike: false,
          position: null,
          font: this.defaultFont,
        });
        return;
      case "pard":
        Object.assign(state, { style: 0, outline: null, inTable: false });
        return;
      case "s":
        state.style = param ?? 0;
        return;
      case "outlinelevel":
        state.outline = param !== null && param < 9 ? param : null;
        return;
      case "intbl":
        state.inTable = on;
        return;
      case "par":
      case "sect":
      case "page":
        this.endParagraph("par");
        return;
      case "cell":
      case "nestcell":
        this.endParagraph("cell");
        return;
      case "row":
        this.endParagraph("row");
        return;
      case "line":
        this.raw("<br>");
        return;
    }
    if (word.startsWith("ul") && word !== "ulc") state.underline = on;
    else if (SYMBOLS[word]) this.text(SYMBOLS[word]);
  }

  private bookmark() {
    const match = /^([^}]*)\}/.exec(this.source.slice(this.index, this.index + 256));
    if (match) this.raw(`<span id="${escapeHtml(match[1]!.trim())}"></span>`);
  }

  private linkStart() {
    const instruction = this.state.field?.instruction ?? "";
    const match = /HYPERLINK\s+(?:\\l\s+"([^"]*)"|"([^"]*)"(?:\s+\\l\s+"([^"]*)")?)/.exec(instruction);
    if (!match) return;
    const href = match[1] !== undefined ? `#${match[1]}` : match[3] ? `${match[2]}#${match[3]}` : match[2]!;
    this.raw(`<a href="${escapeHtml(href)}">`);
    this.state.linkOpen = true;
  }

  private footnote() {
    const number = this.notes.length + this.openNotes() + 1;
    this.raw(`<sup><a href="#note-${number}" id="note-ref-${number}">[${number}]</a></sup>`);
    this.state.sink = newSink();
    Object.assign(this.state, { style: 0, outline: null, inTable: false, linkOpen: false });
  }

  private openNotes(): number {
    const sinks = new Set([...this.stack, this.state].map((state) => state.sink));
    return sinks.size - 1;
  }

  private byte(code: number) {
    const state = this.state;
    const charset = this.fontCharsets.get(state.font);
    if (state.destination === "listtext" && charset === SYMBOL_FONT_CHARSET) {
      this.flushBytes();
      this.text(SYMBOL_BULLETS[code] ?? "•");
      return;
    }
    const codepage =
      this.fontCodepages.get(state.font) ??
      (charset !== undefined && CHARSET_CODEPAGES[charset]) ??
      this.codepage;
    const label = labelOf(codepage || this.codepage);
    if (label !== this.bytesLabel) this.flushBytes();
    this.bytesLabel = label;
    this.bytes.push(code);
  }

  private flushBytes() {
    if (!this.bytes.length) return;
    const label = this.bytesLabel;
    let decoder = this.decoders.get(label);
    if (!decoder) {
      try {
        decoder = new TextDecoder(label);
      } catch {
        decoder = new TextDecoder("windows-1252");
      }
      this.decoders.set(label, decoder);
    }
    const text = decoder.decode(new Uint8Array(this.bytes));
    this.bytes = [];
    this.text(text);
  }

  private text(text: string) {
    const state = this.state;
    switch (state.destination) {
      case "title":
        this.title += text;
        return;
      case "author":
        this.author += text;
        return;
      case "fldinst":
        if (state.field) state.field.instruction += text;
        return;
      case "stylesheet":
        this.styleNames.set(state.style, (this.styleNames.get(state.style) ?? "") + text);
        return;
      case "body":
      case "listtext":
        break;
      default:
        return;
    }
    const format = [state.bold, state.italic, state.underline, state.strike, state.position].join();
    if (format !== this.pendingFormat) this.flushText();
    this.pendingFormat = format;
    this.pending += text;
  }

  private flushText() {
    if (!this.pending) return;
    const [bold, italic, underline, strike, position] = this.pendingFormat.split(",");
    let html = escapeHtml(this.pending);
    if (position) html = `<${position}>${html}</${position}>`;
    if (strike === "true") html = `<s>${html}</s>`;
    if (underline === "true") html = `<u>${html}</u>`;
    if (italic === "true") html = `<em>${html}</em>`;
    if (bold === "true") html = `<strong>${html}</strong>`;
    this.state.sink.paragraph += html;
    this.pending = "";
  }

  private raw(html: string) {
    if (!["body", "listtext"].includes(this.state.destination)) return;
    this.flushText();
    this.state.sink.paragraph += html;
  }

  private headingTag(): { tag: string; className?: string } {
    const name = (this.styleNames.get(this.state.style) ?? "").replace(/;\s*$/, "").trim().toLowerCase();
    if (name === "title") return { tag: "h1", className: DOCUMENT_TITLE_CLASS };
    if (name === "subtitle") return { tag: "p", className: "pt-doc-subtitle" };
    const level = /^heading (\d)$/.exec(name)?.[1];
    if (level) return { tag: `h${Math.min(6, Number(level))}` };
    if (this.state.outline !== null) return { tag: `h${Math.min(6, this.state.outline + 1)}` };
    return { tag: "p" };
  }

  private endParagraph(kind: "par" | "cell" | "row") {
    this.flushText();
    const sink = this.state.sink;
    const html = sink.paragraph;
    sink.paragraph = "";
    if (kind === "row") {
      if (hasContent(html)) sink.cell.push(`<p>${html}</p>`);
      if (sink.cell.length) sink.row.push(sink.cell.join(""));
      sink.cell = [];
      if (sink.row.length) sink.rows.push(sink.row);
      sink.row = [];
      return;
    }
    if (kind === "cell" || this.state.inTable) {
      if (hasContent(html)) sink.cell.push(`<p>${html}</p>`);
      if (kind === "cell") {
        sink.row.push(sink.cell.join(""));
        sink.cell = [];
      }
      return;
    }
    this.closeTable(sink);
    if (!hasContent(html)) return;
    const { tag, className } = this.headingTag();
    sink.blocks.push(`<${tag}${className ? ` class="${className}"` : ""}>${html}</${tag}>`);
  }

  private closeTable(sink: Sink) {
    if (sink.row.length || sink.cell.length) {
      sink.row.push(sink.cell.join(""));
      sink.rows.push(sink.row);
      sink.cell = [];
      sink.row = [];
    }
    if (!sink.rows.length) return;
    const rows = sink.rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`);
    sink.blocks.push(`<table>${rows.join("")}</table>`);
    sink.rows = [];
  }
}

export function parseRtf(source: string) {
  const parser = new RtfParser(source);
  const html = parser.parse();
  return {
    html,
    title: parser.title.trim(),
    author: parser.author.trim(),
    language: parser.language,
    formulasMissing: parser.formulasMissing,
  };
}

export async function openRtf(file: Blob, name: string): Promise<ReflowBook> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let source = "";
  for (let start = 0; start < bytes.length; start += BYTE_CHUNK)
    source += String.fromCharCode(...bytes.subarray(start, start + BYTE_CHUNK));
  const { html, title, author, language, formulasMissing } = parseRtf(source);
  return documentBook(
    html,
    {
      format: "rtf",
      title: title || name.replace(/\.[^.]+$/, "") || "Untitled",
      author,
      language: language || undefined,
      notice: formulasMissing ? t("word.formulaNotice") : undefined,
    },
    t("word.empty"),
  );
}
