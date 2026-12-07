import { BLOCK_TAGS, SKIPPED_TAGS, parseBody } from "./dom.ts";
import { plainCopyText } from "../reader/copyText.ts";
import type { ExportBook } from "./model.ts";

export interface MarkdownOptions {
  imageName?: (src: string, index: number) => string | null;
}

interface Context {
  options: MarkdownOptions;
  images: number;
}

const HEADING = /^h([1-6])$/;
const ESCAPED = /([\\*_`[\]])/g;

function wrap(content: string, mark: string): string {
  const core = content.trim();
  if (!core) return content;
  const lead = content.slice(0, content.length - content.trimStart().length);
  const trail = content.slice(content.trimEnd().length);
  return `${lead}${mark}${core}${mark}${trail}`;
}

function inline(node: Node, context: Context): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return (node.textContent ?? "").replace(/\s+/g, " ").replace(ESCAPED, "\\$1");
  }
  if (!(node instanceof Element)) return "";
  const tag = node.localName;
  if (SKIPPED_TAGS.has(tag)) return "";
  if (tag === "br") return "\n";
  if (tag === "img") {
    const name = context.options.imageName?.(node.getAttribute("src") ?? "", context.images++);
    if (!name) return "";
    return `![${(node.getAttribute("alt") ?? "").replace(ESCAPED, "\\$1")}](${name})`;
  }
  if (tag === "code") return `\`${node.textContent ?? ""}\``;
  const content = Array.from(node.childNodes)
    .map((child) => inline(child, context))
    .join("");
  if (tag === "em" || tag === "i") return wrap(content, "*");
  if (tag === "strong" || tag === "b") return wrap(content, "**");
  if (tag === "a") {
    const href = node.getAttribute("href") ?? "";
    if (!/^(?:https?|mailto|tel):/i.test(href) || !content.trim()) return content;
    return `[${content.trim()}](${href})`;
  }
  return content;
}

function paragraph(buffer: string): string {
  return buffer
    .split("\n")
    .map((line) => line.replace(/ {2,}/g, " ").trim())
    .join("  \n")
    .trim();
}

function list(node: Element, ordered: boolean, context: Context): string {
  const items = Array.from(node.children).filter((child) => child.localName === "li");
  return items
    .map((item, index) => {
      const marker = ordered ? `${index + 1}. ` : "- ";
      const lines = blocks(item, context).join("\n").split("\n");
      return lines.map((line, row) => (row === 0 ? marker : " ".repeat(marker.length)) + line).join("\n");
    })
    .join("\n");
}

function blocks(parent: Node, context: Context): string[] {
  const result: string[] = [];
  let buffer = "";
  const flush = () => {
    const text = paragraph(buffer);
    if (text) result.push(text);
    buffer = "";
  };
  for (const node of Array.from(parent.childNodes)) {
    if (!(node instanceof Element)) {
      buffer += inline(node, context);
      continue;
    }
    const tag = node.localName;
    if (SKIPPED_TAGS.has(tag)) continue;
    if (!BLOCK_TAGS.has(tag)) {
      buffer += inline(node, context);
      continue;
    }
    flush();
    const level = HEADING.exec(tag)?.[1];
    if (level) {
      const text = paragraph(
        Array.from(node.childNodes)
          .map((child) => inline(child, context))
          .join(""),
      );
      if (text) result.push(`${"#".repeat(Number(level))} ${text}`);
    } else if (tag === "ul" || tag === "ol") {
      const text = list(node, tag === "ol", context);
      if (text) result.push(text);
    } else if (tag === "blockquote") {
      const text = blocks(node, context).join("\n\n");
      if (text) {
        result.push(
          text
            .split("\n")
            .map((line) => (line ? `> ${line}` : ">"))
            .join("\n"),
        );
      }
    } else if (tag === "pre") {
      result.push(`\`\`\`\n${(node.textContent ?? "").replace(/\n$/, "")}\n\`\`\``);
    } else if (tag === "hr") result.push("---");
    else result.push(...blocks(node, context));
  }
  flush();
  return result;
}

export function htmlToMarkdown(html: string, options: MarkdownOptions = {}): string {
  return blocks(parseBody(html), { options, images: 0 }).join("\n\n");
}

export function bookToMarkdown(book: ExportBook): string {
  const parts: string[] = [`# ${plainCopyText(book.title)}`];
  if (book.author) parts.push(`*${plainCopyText(book.author)}*`);
  for (const chapter of book.chapters) {
    const body = htmlToMarkdown(chapter.html);
    if (chapter.title && !body.startsWith("#")) parts.push(`## ${plainCopyText(chapter.title)}`);
    if (body) parts.push(body);
  }
  return `${parts.join("\n\n")}\n`;
}
