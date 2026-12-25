import { HEADING_SELECTOR, headingText } from "./headings.ts";
import type { Chapter, ReflowBook, Target, TocItem } from "./types.ts";

export const SPLIT_ABOVE = 32_000;
const PART_SIZE = 16_000;
const CONTAINERS = new Set(["DIV", "SECTION", "ARTICLE", "MAIN", "BLOCKQUOTE", "ASIDE"]);

interface HtmlPart {
  html: string;
  joinDepth: number;
}

function elementOf(html: string): HTMLElement {
  const root = document.createElement("div");
  root.innerHTML = html;
  return root;
}

export function splitHtml(html: string, partSize = PART_SIZE): HtmlPart[] {
  return splitChildren(elementOf(html), partSize).filter((part) => part.html.trim());
}

function htmlOf(node: Node): string {
  if (node instanceof Element) return node.outerHTML;
  if (node.nodeType !== Node.TEXT_NODE) return "";
  const holder = document.createElement("div");
  holder.append(node.cloneNode());
  return holder.innerHTML;
}

function splitChildren(container: Element, partSize: number): HtmlPart[] {
  const parts: HtmlPart[] = [];
  let current = "";
  const flush = () => {
    if (current) parts.push({ html: current, joinDepth: 0 });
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
        shell.innerHTML = inner.html;
        parts.push({ html: shell.outerHTML, joinDepth: index > 0 ? inner.joinDepth + 1 : 0 });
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
    for (const [part, { html, joinDepth }] of splitHtml(chapter.html, partSize).entries()) {
      const holder = elementOf(html);
      for (const element of Array.from(holder.querySelectorAll("[id]")))
        anchors.set(element.id, parted.length);
      parted.push({
        html,
        text: holder.textContent ?? "",
        title: chapter.title,
        ...(part > 0 && { joinDepth }),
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
    const holder = elementOf(chapter.html);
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

function appendPart(whole: Element, part: Chapter): void {
  let target = whole;
  let source: Element = elementOf(part.html);
  for (let depth = part.joinDepth ?? 0; depth > 0; depth--) {
    if (!target.lastElementChild || !source.firstElementChild) break;
    target = target.lastElementChild;
    source = source.firstElementChild;
  }
  target.append(...source.childNodes);
}

export interface JoinedChapter {
  title: string;
  html: string;
  firstUnit: number;
}

export function joinSplitChapters(parts: Chapter[]): { chapters: JoinedChapter[]; chapterOf: number[] } {
  const chapterOf: number[] = [];
  const groups: Chapter[][] = [];
  const firstUnits: number[] = [];
  parts.forEach((part, unit) => {
    if (part.joinDepth === undefined || !groups.length) {
      groups.push([]);
      firstUnits.push(unit);
    }
    groups.at(-1)!.push(part);
    chapterOf.push(groups.length - 1);
  });
  const moved = groups.length < parts.length;
  const chapters = groups.map((group, index) => {
    const { title, html } = group[0]!;
    const chapter = { title, html, firstUnit: firstUnits[index]! };
    if (!moved || (group.length === 1 && !html.includes("data-unit"))) return chapter;
    const whole = elementOf(html);
    for (const part of group.slice(1)) appendPart(whole, part);
    for (const link of Array.from(whole.querySelectorAll("a[data-unit]"))) {
      const unit = Number(link.getAttribute("data-unit"));
      link.setAttribute("data-unit", String(chapterOf[unit] ?? unit));
    }
    return { ...chapter, html: whole.innerHTML };
  });
  return { chapters, chapterOf };
}
