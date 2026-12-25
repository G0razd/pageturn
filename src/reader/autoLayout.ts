import { phonePosture } from "./layout.ts";

export const AUTO = "auto";
export type Auto = typeof AUTO;

export const AUTO_KEYS = ["scale", "marginX", "marginY", "pageWidth", "columnWidth"] as const;
export type AutoKey = (typeof AUTO_KEYS)[number];
export type AutoLayout = Record<AutoKey, number>;

export interface Screen {
  width: number;
  height: number;
  view: "book" | "scroll";
}

export const DEFAULT_SCREEN: Screen = { width: 1366, height: 768, view: "book" };

const BARS_HEIGHT = 104;
const TABLET_WIDTH = 1024;
const WIDE_WIDTH = 1600;
const WIDE_HEIGHT = 900;
const TINY_WIDTH = 340;

const even = (value: number) => Math.round(value / 2) * 2;

const phoneSideMargin = (width: number) => Math.min(24, Math.max(16, even(width * 0.055)));

export function autoLayout({ width, height, view }: Screen): AutoLayout {
  const top = (book: number, scroll: number) => (view === "book" ? book : scroll);
  const page = { pageWidth: 760, columnWidth: 40 };
  const posture = phonePosture(width, height - BARS_HEIGHT);
  if (posture === "upright")
    return {
      ...page,
      scale: width < TINY_WIDTH ? 0.95 : 1,
      marginX: phoneSideMargin(width),
      marginY: top(40, 12),
    };
  if (posture === "sideways") return { ...page, scale: 1, marginX: 24, marginY: top(20, 10) };
  if (width < TABLET_WIDTH) return { ...page, scale: 1.05, marginX: 40, marginY: top(52, 24) };
  if (width >= WIDE_WIDTH && height >= WIDE_HEIGHT)
    return { ...page, columnWidth: 44, scale: 1.1, marginX: 48, marginY: top(56, 24) };
  return { ...page, scale: 1, marginX: 28, marginY: top(48, 24) };
}
