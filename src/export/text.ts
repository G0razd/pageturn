import type { PagedBook } from "../book/types.ts";
import { plainCopyText } from "../reader/copyText.ts";
import { BLOCK_TAGS, SKIPPED_TAGS, parseBody } from "./dom.ts";
import type { ExportBook } from "./model.ts";

export interface ProgressOptions {
  onProgress?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

function collectBlocks(parent: Node, blocks: string[]) {
  let inline = "";
  const flush = () => {
    const text = inline.replace(/\s+/g, " ").trim();
    if (text) blocks.push(text);
    inline = "";
  };
  for (const node of Array.from(parent.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      inline += node.textContent ?? "";
      continue;
    }
    if (!(node instanceof Element)) continue;
    const tag = node.localName;
    if (SKIPPED_TAGS.has(tag)) continue;
    if (tag === "br") inline += " ";
    else if (BLOCK_TAGS.has(tag)) {
      flush();
      collectBlocks(node, blocks);
    } else inline += node.textContent ?? "";
  }
  flush();
}

function htmlBlocks(html: string): string[] {
  const blocks: string[] = [];
  collectBlocks(parseBody(html), blocks);
  return blocks;
}

export function bookToText(book: ExportBook): string {
  const parts: string[] = [book.title];
  if (book.author) parts.push(book.author);
  for (const chapter of book.chapters) {
    const blocks = htmlBlocks(chapter.html);
    if (chapter.title && blocks[0] !== chapter.title) parts.push(chapter.title);
    parts.push(...blocks);
  }
  return plainCopyText(parts.join("\n\n"));
}

export async function extractPageTexts(book: PagedBook, { onProgress, signal }: ProgressOptions = {}) {
  const pages: string[] = [];
  for (let index = 0; index < book.pageCount; index++) {
    signal?.throwIfAborted();
    pages.push(plainCopyText(await book.pageText(index)));
    onProgress?.(index + 1, book.pageCount);
  }
  return pages;
}
