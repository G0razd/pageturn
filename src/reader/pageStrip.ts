const READING_LINE = 1 / 3;

export interface PageStrip {
  tops: number[];
  heights: number[];
}

export interface StripPlace {
  page: number;
  share: number;
}

export function pageStrip(aspects: number[], width: number, gap: number): PageStrip {
  const heights = aspects.map((aspect) => width / aspect);
  let next = 0;
  const tops = heights.map((height) => {
    const top = next;
    next += height + gap;
    return top;
  });
  return { tops, heights };
}

const isOnScreen = ({ tops, heights }: PageStrip, page: number, scrollTop: number, viewHeight: number) =>
  tops[page]! < scrollTop + viewHeight && tops[page]! + heights[page]! > scrollTop;

export function stripPlace(
  strip: PageStrip,
  scrollTop: number,
  viewHeight: number,
  held: number | null,
): StripPlace {
  const line = scrollTop + viewHeight * READING_LINE;
  const page =
    held !== null && isOnScreen(strip, held, scrollTop, viewHeight)
      ? held
      : Math.max(
          0,
          strip.tops.findLastIndex((top) => top <= line),
        );
  return { page, share: (scrollTop - strip.tops[page]!) / strip.heights[page]! };
}

export const placeTop = ({ tops, heights }: PageStrip, { page, share }: StripPlace): number =>
  tops[page]! + share * heights[page]!;
