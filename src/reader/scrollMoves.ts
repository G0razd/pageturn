const SCROLL_ROUNDING = 2;
const READER_KEEPS_MOVING_MS = 200;

interface ScrollShape {
  scrollHeight: number;
  clientHeight: number;
  clientWidth: number;
}

export interface ScrollMoves {
  readerMoves(ms: number): void;
  layoutMoved(top: number): void;
  learnShape(shape: ScrollShape): void;
  isReader(top: number, shape: ScrollShape): boolean;
}

const sameShape = (a: ScrollShape, b: ScrollShape) =>
  a.scrollHeight === b.scrollHeight && a.clientHeight === b.clientHeight && a.clientWidth === b.clientWidth;

const copyShape = ({ scrollHeight, clientHeight, clientWidth }: ScrollShape): ScrollShape => ({
  scrollHeight,
  clientHeight,
  clientWidth,
});

export function scrollMoves(now: () => number = () => performance.now()): ScrollMoves {
  let known: ScrollShape | null = null;
  let readerUntil = 0;
  let layoutTop: number | null = null;
  return {
    readerMoves(ms) {
      readerUntil = now() + ms;
      layoutTop = null;
    },
    layoutMoved(top) {
      readerUntil = 0;
      layoutTop = top;
    },
    learnShape(shape) {
      known = copyShape(shape);
    },
    isReader(top, shape) {
      const reshaped = known !== null && !sameShape(known, shape);
      const still = layoutTop !== null && Math.abs(top - layoutTop) <= SCROLL_ROUNDING;
      known = copyShape(shape);
      if (now() >= readerUntil && (still || reshaped)) {
        layoutTop = top;
        return false;
      }
      readerUntil = Math.max(readerUntil, now() + READER_KEEPS_MOVING_MS);
      layoutTop = null;
      return true;
    },
  };
}
