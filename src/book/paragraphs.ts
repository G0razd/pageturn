export const SHORT_LINE = 60;

const LONG_LINE = 100;
const UNWRAPPED_LINE = 160;
const UNWRAPPED_SPREAD = 1.5;
const WIDE_LINE_RANK = 0.95;
const LINES_PER_GAP = 4;
const MARGIN_SHARE = 0.2;
const MIN_INDENT = 2;
const TAB_WIDTH = 4;
const IDEOGRAPHIC_SPACE = String.fromCharCode(0x3000);
const DOUBLE_WIDTH = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;

const isBlank = (line: string) => !line.trim();

function widthOf(line: string): number {
  const text = line.trim();
  return text.length + (text.match(DOUBLE_WIDTH)?.length ?? 0);
}

function indentOf(line: string): number {
  let indent = 0;
  for (const char of line) {
    if (char.trim()) break;
    indent += char === "\t" ? TAB_WIDTH : char === IDEOGRAPHIC_SPACE ? 2 : 1;
  }
  return indent;
}

const ranked = (sorted: number[], share: number) => sorted[Math.floor((sorted.length - 1) * share)] ?? 0;

function isUnwrapped(written: string[]): boolean {
  const widths = written.map(widthOf).sort((a, b) => a - b);
  const wide = ranked(widths, WIDE_LINE_RANK);
  return wide > UNWRAPPED_LINE || (wide > LONG_LINE && wide >= ranked(widths, 0.5) * UNWRAPPED_SPREAD);
}

function marginOf(written: string[]): number {
  const indents = written.map(indentOf).sort((a, b) => a - b);
  return (
    indents.find(
      (indent, index) => indents.lastIndexOf(indent) - index + 1 >= indents.length * MARGIN_SHARE,
    ) ?? 0
  );
}

function blocksOfLines(lines: string[]): string[][] {
  const blocks: string[][] = [[]];
  for (const line of lines) {
    if (isBlank(line)) blocks.push([]);
    else blocks[blocks.length - 1]!.push(line);
  }
  return blocks.filter((block) => block.length);
}

function paragraphStart(written: string[], gaps: number): ((line: string) => boolean) | null {
  if (gaps * LINES_PER_GAP <= written.length && isUnwrapped(written)) return () => true;
  const margin = marginOf(written);
  const isIndented = (line: string) => indentOf(line) >= margin + MIN_INDENT;
  const indented = written.filter(isIndented).length;
  return indented && gaps * LINES_PER_GAP <= indented ? isIndented : null;
}

export function separateParagraphs(lines: string[]): string[] {
  const written = lines.filter((line) => !isBlank(line));
  const blocks = blocksOfLines(lines);
  const starts = paragraphStart(written, blocks.length - 1);
  if (!starts) return lines;
  return blocks.flatMap((block) => [
    ...(block.every((line) => widthOf(line) <= SHORT_LINE)
      ? block
      : block.flatMap((line) => (starts(line) ? ["", line] : [line]))),
    "",
  ]);
}
