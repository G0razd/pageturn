import type { PagedBook } from "../book/types.ts";
import { plainCopyText } from "../reader/copyText.ts";
import { BLOCK_TAGS, SKIPPED_TAGS, isDataTable, parseBody, rawText, tableRows } from "./dom.ts";
import { formulaText } from "./mathLine.ts";
import { titlesInText, type ExportBook } from "./model.ts";

export interface ProgressOptions {
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

const LINE_END_HYPHEN = /[\u00AD\u2010][^\S\n]*$/gm;

const singleLine = (text: string) => text.replace(/\s+/g, " ").trim();

const withoutSpaces = (text: string) => text.replace(/\s+/g, "");

export function textBlocks(root: Node, formula: (math: Element) => string = formulaText): string[] {
  const blocks: string[] = [];
  let buffer = "";
  const push = (text: string) => {
    if (text) blocks.push(text);
  };
  const flush = () => {
    push(plainCopyText(buffer));
    buffer = "";
  };
  const walk = (parent: Node) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) buffer += (node.textContent ?? "").replace(/\s+/g, " ");
      if (!(node instanceof Element) || SKIPPED_TAGS.has(node.localName)) continue;
      if (node.localName === "br") buffer += "\n";
      else if (node.localName === "math") buffer += formula(node);
      else if (BLOCK_TAGS.has(node.localName)) {
        flush();
        block(node);
        flush();
      } else walk(node);
    }
  };
  const block = (node: Element) => {
    if (node.localName === "pre") buffer += rawText(node);
    else if (isDataTable(node)) {
      if (node.caption) push(textBlocks(node.caption).join("\n"));
      push(
        tableRows(node, cellText)
          .map((row) => row.join("\t"))
          .join("\n"),
      );
    } else walk(node);
  };
  walk(root);
  flush();
  return blocks;
}

const unformattedMath = (math: Element) => math.textContent ?? "";

function startsWithTitle(body: HTMLElement, blocks: string[], title: string): boolean {
  const isTitle = (block = "") => withoutSpaces(block) === withoutSpaces(title);
  return (
    isTitle(blocks[0]) || (!!body.querySelector("math") && isTitle(textBlocks(body, unformattedMath)[0]))
  );
}

const cellText = (cell: Element) => singleLine(textBlocks(cell).join(" "));

export function bookToText(book: ExportBook): string {
  const parts = [plainCopyText(book.title), plainCopyText(book.author)];
  const titles = titlesInText(book);
  for (const [index, chapter] of book.chapters.entries()) {
    const body = parseBody(chapter.html);
    const blocks = textBlocks(body);
    const title = titles[index]!;
    if (!startsWithTitle(body, blocks, title)) parts.push(title);
    parts.push(...blocks);
  }
  return parts.filter(Boolean).join("\n\n");
}

export const hasText = (book: ExportBook) =>
  book.chapters.some(({ html }) => textBlocks(parseBody(html)).length > 0);

export async function extractPageTexts(book: PagedBook, { onProgress, signal }: ProgressOptions = {}) {
  const pages: string[] = [];
  for (let index = 0; index < book.pageCount; index++) {
    signal?.throwIfAborted();
    const text = await (book.paragraphText?.(index) ?? book.pageText(index));
    pages.push(plainCopyText(text.replace(LINE_END_HYPHEN, "-")));
    onProgress?.(index + 1, book.pageCount);
  }
  return pages;
}
