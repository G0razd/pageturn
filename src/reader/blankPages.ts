import { columnAt, type PageGeometry } from "./layout.ts";

const VISIBLE_CHARACTER = /[^\p{White_Space}\p{Default_Ignorable_Code_Point}\p{Cc}]/u;
const PICTURES = "img, svg, video, canvas, math";
const EDGE_SLACK = 2;

type ColumnSize = Pick<PageGeometry, "contentWidth" | "gap">;

export interface InkBox {
  left: number;
  right: number;
}

export const hasVisibleText = (text: string) => VISIBLE_CHARACTER.test(text);

export function columnsUnder({ left, right }: InkBox, { contentWidth, gap }: ColumnSize): number[] {
  const first = columnAt(left, contentWidth, gap);
  const last = Math.floor((right - EDGE_SLACK) / (contentWidth + gap));
  return Array.from({ length: Math.max(1, last - first + 1) }, (_, index) => first + index);
}

export function keptColumns(inked: readonly boolean[], sharesFirst: boolean): number[] {
  if (!inked.includes(true)) return [];
  return inked.flatMap((filled, column) => (filled || (sharesFirst && column === 0) ? [column] : []));
}

export function pageOfColumn(kept: readonly number[], column: number): number {
  const page = kept.findIndex((candidate) => candidate >= column);
  return page === -1 ? Math.max(0, kept.length - 1) : page;
}

export function inkedColumns(columns: HTMLElement, size: ColumnSize, count: number): boolean[] {
  const inked = Array.from({ length: count }, () => false);
  const origin = columns.getBoundingClientRect().left;
  const under = (rect: DOMRect) =>
    columnsUnder({ left: rect.left - origin, right: rect.right - origin }, size).filter(
      (column) => inked[column] === false,
    );
  const mark = (rects: DOMRectList, isVisible: () => boolean, collapsed = false) => {
    const found = Array.from(rects)
      .filter((rect) => collapsed || (rect.width > 0 && rect.height > 0))
      .flatMap(under);
    if (found.length && isVisible()) for (const column of found) inked[column] = true;
  };

  const ownVisibility = columns.style.visibility;
  columns.style.visibility = "visible";
  const range = document.createRange();
  const texts = document.createTreeWalker(columns, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    if (!hasVisibleText(node.nodeValue ?? "")) continue;
    range.selectNodeContents(node);
    mark(range.getClientRects(), () => isShown(node.parentElement!));
  }
  if (inked.includes(false))
    for (const element of Array.from(columns.querySelectorAll(PICTURES)))
      mark(element.getClientRects(), () => isShown(element), isLoading(element));
  if (inked.includes(false))
    for (const element of Array.from(columns.querySelectorAll(":empty")))
      mark(element.getClientRects(), () => isShown(element) && isDrawn(element));
  columns.style.visibility = ownVisibility;
  return inked;
}

const isShown = (element: Element) => getComputedStyle(element).visibility === "visible";

const isLoading = (element: Element) => element instanceof HTMLImageElement && !element.complete;

const isDrawn = (element: Element) =>
  getComputedStyle(element).backgroundImage.includes("(") || hasGeneratedText(element);

function hasGeneratedText(element: Element): boolean {
  return ["::before", "::after"].some((part) => {
    const { content } = getComputedStyle(element, part);
    return content !== "none" && content !== "normal" && hasVisibleText(content.replaceAll('"', ""));
  });
}
