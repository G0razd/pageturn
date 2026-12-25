import type { TextSpan } from "../book/types.ts";

interface TextIndex {
  nodes: Node[];
  ends: number[];
}

const PDF_TEXT_LAYER = ".textLayer";

function indexText(root: Node): TextIndex {
  const countsBreaks = root instanceof Element && root.matches(PDF_TEXT_LAYER);
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | (countsBreaks ? NodeFilter.SHOW_ELEMENT : 0),
  );
  const nodes: Node[] = [];
  const ends: number[] = [];
  let end = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const length = node.nodeName === "BR" ? 1 : (node.nodeValue?.length ?? 0);
    if (!length) continue;
    end += length;
    nodes.push(node);
    ends.push(end);
  }
  return { nodes, ends };
}

function firstEndPast(ends: number[], offset: number): number {
  let low = 0;
  let high = ends.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (ends[middle]! > offset) high = middle;
    else low = middle + 1;
  }
  return low;
}

function rangeIn({ nodes, ends }: TextIndex, start: number, end: number): Range | null {
  if (end <= start) return null;
  const first = firstEndPast(ends, start);
  const last = firstEndPast(ends, end - 1);
  if (last >= nodes.length) return null;
  const range = document.createRange();
  const offsetIn = (index: number, offset: number) =>
    nodes[index]!.nodeName === "BR" ? 0 : offset - (ends[index - 1] ?? 0);
  range.setStart(nodes[first]!, offsetIn(first, start));
  range.setEnd(nodes[last]!, offsetIn(last, end));
  return range;
}

export const textRange = (root: Node, start: number, end: number) => rangeIn(indexText(root), start, end);

export function textRanges(root: Node, spans: readonly Pick<TextSpan, "start" | "end">[]): Range[] {
  if (!spans.length) return [];
  const index = indexText(root);
  return spans.map(({ start, end }) => rangeIn(index, start, end)).filter((range) => range !== null);
}

export function offsetsIn(root: Node, range: Range): { start: number; end: number } | null {
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const before = document.createRange();
  before.setStart(root, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const end = start + range.toString().length;
  return end > start ? { start, end } : null;
}
