const LINE_STEP = 14;
const LINE_TRIES = 6;

export interface ReadingPlace {
  section: HTMLElement;
  element: Element;
  fraction: number;
}

export const fractionAt = (line: number, { top, height }: { top: number; height: number }) =>
  height > 0 ? Math.min(1, Math.max(0, (line - top) / height)) : 0;

export function placeAtLine(article: HTMLElement, line: number): ReadingPlace | null {
  const { left, width } = article.getBoundingClientRect();
  for (let step = 0; step < LINE_TRIES; step++) {
    const y = line + step * LINE_STEP;
    for (const element of document.elementsFromPoint(left + width / 2, y)) {
      const section = element.closest<HTMLElement>("section[data-unit]");
      if (!section || element === section) continue;
      return { section, element, fraction: fractionAt(line, element.getBoundingClientRect()) };
    }
  }
  return null;
}
