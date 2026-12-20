import { HEADING_SELECTOR, headingText } from "./headings.ts";
import type { Chapter, ReflowBook, Target, TocItem } from "./types.ts";

const SPLIT_ABOVE = 32_000;
const PART_SIZE = 16_000;
const CONTAINERS = new Set(["DIV", "SECTION", "ARTICLE", "MAIN", "BLOCKQUOTE", "ASIDE"]);

export function splitHtml(html: string, partSize = PART_SIZE): string[] {
  const root = document.createElement("div");
  root.innerHTML = html;
  return splitChildren(root, partSize).filter((part) => part.trim());
}

function htmlOf(node: Node): string {
  if (node instanceof Element) return node.outerHTML;
  if (node.nodeType !== Node.TEXT_NODE) return "";
  const holder = document.createElement("div");
  holder.append(node.cloneNode());
  return holder.innerHTML;
}

function splitChildren(container: Element, partSize: number): string[] {
  const parts: string[] = [];
  let current = "";
  const flush = () => {
    if (current) parts.push(current);
    current = "";
  };
  for (const child of Array.from(container.childNodes)) {
    const html = htmlOf(child);
    if (
      html.length > partSize &&
      child instanceof Element &&
      CONTAINERS.has(child.tagName) &&
      child.firstElementChild
    ) {
      flush();
      splitChildren(child, partSize).forEach((inner, index) => {
        const shell = child.cloneNode(false) as Element;
        if (index > 0) shell.removeAttribute("id");
        shell.innerHTML = inner;
        parts.push(shell.outerHTML);
      });
      continue;
    }
    if (current && current.length + html.length > partSize) flush();
    current += html;
  }
  flush();
  return parts;
}

export function startsWithHeading(root: Element): boolean {
  for (let node: Element | undefined = root; node; node = firstFilledChild(node))
    if (node !== root && node.matches(HEADING_SELECTOR) && headingText(node)) return true;
  return false;
}

function firstFilledChild(node: Element): Element | undefined {
  return Array.from(node.children).find((child) => child.textContent?.trim() || child.matches("img, svg"));
}

export function splitLargeChapters(
  book: ReflowBook,
  splitAbove = SPLIT_ABOVE,
  partSize = PART_SIZE,
): ReflowBook {
  if (!book.chapters.some((chapter) => chapter.html.length > splitAbove)) return book;
  const parted: Chapter[] = [];
  const first: number[] = [];
  const anchors = new Map<string, number>();
  for (const chapter of book.chapters) {
    first.push(parted.length);
    if (chapter.html.length <= splitAbove) {
      parted.push(chapter);
      continue;
    }
    for (const [part, html] of splitHtml(chapter.html, partSize).entries()) {
      const holder = document.createElement("div");
      holder.innerHTML = html;
      for (const element of Array.from(holder.querySelectorAll("[id]")))
        anchors.set(element.id, parted.length);
      parted.push({
        html,
        text: holder.textContent ?? "",
        title: chapter.title,
        ...(part > 0 && !startsWithHeading(holder) && { continued: true }),
      });
    }
  }

  const unitOf = (unit: number, anchor?: string) =>
    (anchor === undefined ? undefined : anchors.get(anchor)) ?? first[unit] ?? unit;
  const remap = (target: Target): Target => ({ ...target, unit: unitOf(target.unit, target.anchor) });
  const remapToc = (items: TocItem[]): TocItem[] =>
    items.map((item) => ({
      ...item,
      target: item.target ? remap(item.target) : null,
      children: remapToc(item.children),
    }));

  const chapters = parted.map((chapter) => {
    if (!chapter.html.includes("data-unit")) return chapter;
    const holder = document.createElement("div");
    holder.innerHTML = chapter.html;
    for (const link of Array.from(holder.querySelectorAll("a[data-unit]"))) {
      const anchor = link.getAttribute("data-anchor") ?? undefined;
      const unit = unitOf(Number(link.getAttribute("data-unit")), anchor);
      link.setAttribute("data-unit", String(unit));
      if (!anchor) link.setAttribute("href", `#c${unit}`);
    }
    return { ...chapter, html: holder.innerHTML };
  });

  return { ...book, chapters, toc: remapToc(book.toc) };
}
