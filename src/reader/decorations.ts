import type { TextSpan } from "../book/types.ts";
import { textRanges } from "./textRange.ts";

export type Decorations = Readonly<Record<string, readonly TextSpan[]>>;

export function decorationRanges(
  spans: readonly TextSpan[],
  rootsOf: (unit: number) => Iterable<Element>,
): Range[] {
  const byUnit = new Map<number, TextSpan[]>();
  for (const span of spans) {
    const inUnit = byUnit.get(span.unit);
    if (inUnit) inUnit.push(span);
    else byUnit.set(span.unit, [span]);
  }
  return Array.from(byUnit).flatMap(([unit, inUnit]) =>
    Array.from(rootsOf(unit)).flatMap((root) => textRanges(root, inUnit)),
  );
}

export const textLayersOf = (host: Element | null, unit: number): Iterable<Element> =>
  host?.querySelectorAll(`.textLayer[data-unit="${unit}"]`) ?? [];

const supported = () => typeof CSS !== "undefined" && "highlights" in CSS;

export function paintDecorations(decorations: Decorations, rootsOf: (unit: number) => Iterable<Element>) {
  if (!supported()) return;
  for (const [name, spans] of Object.entries(decorations)) {
    const ranges = decorationRanges(spans, rootsOf);
    if (ranges.length) CSS.highlights.set(name, new Highlight(...ranges));
    else CSS.highlights.delete(name);
  }
}

export function clearDecorations(names: readonly string[]) {
  if (!supported()) return;
  for (const name of names) CSS.highlights.delete(name);
}
