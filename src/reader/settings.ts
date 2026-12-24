import { useCallback, useState } from "react";
import type { PageTurn, PerformanceSetting } from "../perf/policy.ts";
import type { BookColors } from "./bookColors.ts";
import { FIT_LAYOUT, LAYOUT_MODES, layoutBeforeModes, type LayoutMode } from "./layoutMode.ts";
import { scrollColumnWidth, type GeometryOptions, type SpreadMode } from "./layout.ts";

export type Theme = "light" | "sepia" | "dark" | "black" | "contrast";
type ViewMode = "book" | "scroll";
export type FontFamily = "serif" | "sans" | "book" | "dyslexia" | "mono" | "publisher";

export interface ReaderSettings {
  layout: LayoutMode;
  theme: Theme;
  bookColors: BookColors;
  font: FontFamily;
  scale: number;
  lineHeight: number;
  justify: boolean;
  hyphenate: boolean;
  paragraphSpacing: number;
  wordSpacing: number;
  marginX: number;
  marginY: number;
  pageWidth: number;
  columnWidth: number;
  spreadMode: SpreadMode;
  pageTurn: PageTurn;
  parallax: boolean;
  bookCase: boolean;
  cleanTitles: boolean;
  performance: PerformanceSetting;
  view: ViewMode;
}

const KEY = "pageturn-settings";

const prefersDark = () => {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
};

export const DEFAULT_SETTINGS: ReaderSettings = {
  ...FIT_LAYOUT,
  layout: "original",
  theme: prefersDark() ? "dark" : "light",
  bookColors: "auto",
  pageTurn: "auto",
  parallax: false,
  bookCase: false,
  cleanTitles: true,
  performance: "auto",
  view: "book",
};

const PAGE_TURNS: readonly string[] = ["auto", "curl", "book3d", "slide", "none"] satisfies PageTurn[];

const BOOK_COLORS: readonly unknown[] = ["auto", "publisher", "theme"] satisfies BookColors[];

const SCALE_STEP = 0.1;
const MIN_SCALE = 0.7;
const MAX_SCALE = 2;

export const stepScale = (scale: number, direction: 1 | -1) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, +(scale + SCALE_STEP * direction).toFixed(2)));

const BOOK_TOGGLES = ["parallax", "bookCase", "cleanTitles"] as const;

export function migrateSettings(stored: Record<string, unknown> | null): ReaderSettings {
  const settings = { ...DEFAULT_SETTINGS, ...stored } as ReaderSettings;
  if (!LAYOUT_MODES.includes(stored?.layout)) {
    settings.layout = layoutBeforeModes(stored);
    settings.parallax = false;
    settings.bookCase = false;
  }
  for (const key of BOOK_TOGGLES)
    if (typeof settings[key] !== "boolean") settings[key] = DEFAULT_SETTINGS[key];
  if (!BOOK_COLORS.includes(settings.bookColors)) settings.bookColors = DEFAULT_SETTINGS.bookColors;
  const turn: unknown = stored?.pageTurn;
  if (turn === "flip") return { ...settings, pageTurn: "book3d" };
  if (typeof turn !== "string" || !PAGE_TURNS.includes(turn))
    return { ...settings, pageTurn: DEFAULT_SETTINGS.pageTurn };
  return settings;
}

function load(): ReaderSettings {
  try {
    return migrateSettings(JSON.parse(localStorage.getItem(KEY) ?? "null") as Record<string, unknown> | null);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useSettings() {
  const [settings, setSettings] = useState(load);
  const update = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((previous) => {
      const next = { ...previous, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        return next;
      }
      return next;
    });
  }, []);
  return [settings, update] as const;
}

export const typographyKey = (settings: ReaderSettings) =>
  [
    settings.layout,
    settings.font,
    settings.scale,
    settings.lineHeight,
    settings.justify,
    settings.hyphenate,
    settings.paragraphSpacing,
    settings.wordSpacing,
    settings.marginX,
    settings.marginY,
    settings.pageWidth,
    settings.spreadMode,
  ].join("|");

const ROOT_FONT_PX = 16;
const textSizeRem = (scale: number) => 1.06 * scale;

export const geometryOptions = (settings: ReaderSettings): GeometryOptions => ({
  marginX: settings.marginX,
  marginY: settings.marginY,
  pageWidth: settings.pageWidth,
  spreadMode: settings.spreadMode,
  fontSize: textSizeRem(settings.scale) * ROOT_FONT_PX,
});

const FONT_STACKS: Record<FontFamily, string> = {
  serif: '"Literata", "Iowan Old Style", "Palatino Linotype", Georgia, serif',
  sans: '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif',
  book: '"Literata", serif',
  dyslexia: '"OpenDyslexic", "Comic Sans MS", sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace',
  publisher: "inherit",
};

export function typographyStyle(settings: ReaderSettings): Record<string, string> {
  return {
    "--pt-font": FONT_STACKS[settings.font],
    "--pt-font-size": `${textSizeRem(settings.scale).toFixed(3)}rem`,
    "--pt-line": settings.layout === "original" ? "normal" : String(settings.lineHeight),
    "--pt-align": settings.justify ? "justify" : "start",
    "--pt-hyphens": settings.hyphenate ? "auto" : "manual",
    "--pt-para": `${settings.paragraphSpacing}em`,
    "--pt-word": `${settings.wordSpacing}em`,
    "--pt-margin-x": `${settings.marginX}px`,
    "--pt-margin-y": `${settings.marginY}px`,
    "--pt-column": scrollColumnWidth(settings.columnWidth),
  };
}
