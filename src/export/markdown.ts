import { BLOCK_TAGS, SKIPPED_TAGS, hasBlocks, isDataTable, parseBody, rawText, tableRows } from "./dom.ts";
import { plainCopyText } from "../reader/copyText.ts";
import { formulaText } from "./mathLine.ts";
import { titlesInText, type ExportBook } from "./model.ts";

export interface MarkdownOptions {
  imageName?: (src: string, index: number) => string | null;
}

interface Context {
  options: MarkdownOptions;
  images: number;
}

const HEADING = /^h([1-6])$/;
const ESCAPED = /([\\*_`[\]<])/g;
const LINE_MARK = /^(?:(\d{1,9})(?=[.)](?:\s|$))|(?=[#>]|[+-](?:\s|$)|--+$|=+$|~~~))/;
const CODE_BREAK = "\r";

const escapeInline = (text: string) => text.replace(ESCAPED, "\\$1");

const escapeLineStart = (line: string) => line.replace(LINE_MARK, "$1\\");

const singleLine = (text: string) => text.replace(/\s+/g, " ").trim();

function wrap(content: string, mark: string): string {
  const core = content.trim();
  if (!core) return content;
  const lead = content.slice(0, content.length - content.trimStart().length);
  const trail = content.slice(content.trimEnd().length);
  return `${lead}${mark}${core}${mark}${trail}`;
}

type Decorate = (content: string) => string;

const plain: Decorate = (content) => content;

function decorate(element: Element, content: string): string {
  const tag = element.localName;
  if (tag === "em" || tag === "i") return wrap(content, "*");
  if (tag === "strong" || tag === "b") return wrap(content, "**");
  if (tag === "a") {
    const href = element.getAttribute("href") ?? "";
    if (!/^(?:https?|mailto|tel):/i.test(href) || !content.trim()) return content;
    return `[${content.trim()}](${href})`;
  }
  return content;
}

function inline(node: Node, context: Context): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeInline((node.textContent ?? "").replace(/\s+/g, " "));
  }
  if (!(node instanceof Element)) return "";
  const tag = node.localName;
  if (SKIPPED_TAGS.has(tag)) return "";
  if (tag === "br") return "\n";
  if (tag === "math") return escapeInline(formulaText(node));
  if (tag === "img") {
    const name = context.options.imageName?.(node.getAttribute("src") ?? "", context.images++);
    if (!name) return "";
    return `![${escapeInline(node.getAttribute("alt") ?? "")}](${name})`;
  }
  if (tag === "code") return `\`${rawText(node).replaceAll("\n", CODE_BREAK)}\``;
  const content = decorate(node, inlineContent(node, context));
  return BLOCK_TAGS.has(tag) ? ` ${content} ` : content;
}

function inlineContent(parent: Element, context: Context): string {
  return Array.from(parent.childNodes)
    .map((child) => inline(child, context))
    .join("");
}

const tidyLines = (lines: string[]) => lines.map((line) => line.replace(/ {2,}/g, " ").trim()).join("  \n");

function paragraph(buffer: string): string {
  return buffer
    .split("\n")
    .map((line) => escapeLineStart(tidyLines(line.split(CODE_BREAK))))
    .join("  \n")
    .trim();
}

function list(node: Element, ordered: boolean, context: Context, style: Decorate): string {
  const items = Array.from(node.children).filter((child) => child.localName === "li");
  return items
    .map((item, index) => {
      const marker = ordered ? `${index + 1}. ` : "- ";
      const lines = blocks(item, context, style).join("\n").split("\n");
      return lines.map((line, row) => (row === 0 ? marker : " ".repeat(marker.length)) + line).join("\n");
    })
    .join("\n");
}

function table(node: HTMLTableElement, context: Context, style: Decorate): string[] {
  const caption = node.caption ? blocks(node.caption, context, style) : [];
  const rows = tableRows(node, (cell) => singleLine(style(inlineContent(cell, context))));
  return [...caption, rows.map((row) => escapeLineStart(row.join(" | "))).join("  \n")];
}

function quote(text: string): string {
  return text
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");
}

function block(node: Element, context: Context, style: Decorate): string[] {
  const tag = node.localName;
  const level = HEADING.exec(tag)?.[1];
  if (level) {
    const text = singleLine(style(inlineContent(node, context)));
    return text ? [`${"#".repeat(Number(level))} ${text}`] : [];
  }
  if (tag === "ul" || tag === "ol") return [list(node, tag === "ol", context, style)];
  if (tag === "pre") return [`\`\`\`\n${rawText(node).replace(/\n$/, "")}\n\`\`\``];
  if (tag === "hr") return ["---"];
  if (isDataTable(node)) return table(node, context, style);
  const inner = blocks(node, context, style);
  return tag === "blockquote" && inner.length ? [quote(inner.join("\n\n"))] : inner;
}

function blocks(root: Node, context: Context, rootStyle: Decorate = plain): string[] {
  const result: string[] = [];
  let buffer = "";
  const flush = () => {
    result.push(paragraph(buffer));
    buffer = "";
  };
  const walk = (parent: Node, style: Decorate) => {
    let run = "";
    const endRun = () => {
      buffer += style(run);
      run = "";
    };
    for (const node of Array.from(parent.childNodes)) {
      if (!(node instanceof Element) || SKIPPED_TAGS.has(node.localName)) run += inline(node, context);
      else if (BLOCK_TAGS.has(node.localName)) {
        endRun();
        flush();
        result.push(...block(node, context, style));
      } else if (hasBlocks(node)) {
        endRun();
        walk(node, (content) => style(decorate(node, content)));
      } else run += inline(node, context);
    }
    endRun();
  };
  walk(root, rootStyle);
  flush();
  return result.filter(Boolean);
}

export function htmlToMarkdown(html: string, options: MarkdownOptions = {}): string {
  return blocks(parseBody(html), { options, images: 0 }).join("\n\n");
}

const titleText = (text: string) => escapeInline(singleLine(plainCopyText(text)));

export function bookToMarkdown(book: ExportBook): string {
  const parts: string[] = [`# ${titleText(book.title)}`];
  if (book.author) parts.push(`*${titleText(book.author)}*`);
  const titles = titlesInText(book);
  for (const [index, chapter] of book.chapters.entries()) {
    const body = htmlToMarkdown(chapter.html);
    if (titles[index] && !body.startsWith("#")) parts.push(`## ${titleText(titles[index])}`);
    if (body) parts.push(body);
  }
  return `${parts.join("\n\n")}\n`;
}
