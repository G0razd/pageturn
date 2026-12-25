import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { PageTurn, PerformanceSetting } from "../perf/policy.ts";
import type { BookColors } from "./bookColors.ts";
import { ownColorsStyle, storedOwnColors, THEME_COLORS, type OwnColors } from "./ownColors.ts";
import { useStored } from "./useStored.ts";
import { AUTO, AUTO_KEYS, type Auto, type AutoKey } from "./autoLayout.ts";
import {
  FIT_LAYOUT,
  FIXED_DEFAULTS,
  LAYOUT_MODES,
  layoutBeforeModes,
  type LayoutMode,
} from "./layoutMode.ts";
import {
  isPhoneStage,
  scrollColumnWidth,
  scrollLimits,
  stagePage,
  marginLimits,
  type GeometryOptions,
  type MarginLimits,
  type SpreadMode,
} from "./layout.ts";

export type BuiltInTheme = keyof typeof THEME_COLORS;
type Theme = BuiltInTheme | "own";
type ViewMode = "book" | "scroll";
export type FontFamily = "serif" | "sans" | "book" | "dyslexia" | "mono" | "publisher";

export interface ReaderSettings {
  layout: LayoutMode;
  theme: Theme;
  ownColors: OwnColors | null;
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
  preset: string | null;
}

const SETTINGS_VERSION = 2;

export type SavedSettings = Omit<ReaderSettings, AutoKey> &
  Record<AutoKey, number | Auto> & { version: typeof SETTINGS_VERSION };

const KEY = "pageturn-settings";

const prefersDark = () => {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
};

export const DEFAULT_SETTINGS: SavedSettings = {
  version: SETTINGS_VERSION,
  ...FIT_LAYOUT,
  layout: "original",
  theme: prefersDark() ? "dark" : "light",
  ownColors: null,
  bookColors: "auto",
  pageTurn: "auto",
  parallax: false,
  bookCase: false,
  cleanTitles: true,
  performance: "auto",
  view: "book",
  preset: null,
};

const PAGE_TURNS: readonly string[] = ["auto", "curl", "book3d", "slide", "none"] satisfies PageTurn[];

const BOOK_COLORS: readonly unknown[] = ["auto", "publisher", "theme"] satisfies BookColors[];

const SCALE_STEP = 0.1;
const MIN_SCALE = 0.7;
const MAX_SCALE = 2;

export const stepScale = (scale: number, direction: 1 | -1) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, +(scale + SCALE_STEP * direction).toFixed(2)));

const BOOK_TOGGLES = ["parallax", "bookCase", "cleanTitles"] as const;

const OLD_PHONE_MARGIN = 0.65;

function migrateSize(key: AutoKey, value: unknown, fixedSizes: boolean, phone: boolean): number | Auto {
  if (typeof value !== "number" || !Number.isFinite(value)) return AUTO;
  if (!fixedSizes) return value;
  if (value === FIXED_DEFAULTS[key]) return AUTO;
  return phone && (key === "marginX" || key === "marginY")
    ? Math.round((value * OLD_PHONE_MARGIN) / 2) * 2
    : value;
}

const onPhone = () => {
  try {
    return (
      window.matchMedia("(pointer: coarse)").matches && isPhoneStage(window.innerWidth, window.innerHeight)
    );
  } catch {
    return false;
  }
};

export function migrateSettings(stored: Record<string, unknown> | null, phone = onPhone()): SavedSettings {
  const settings = { ...DEFAULT_SETTINGS, ...stored, version: SETTINGS_VERSION } as SavedSettings;
  const fixedSizes = stored?.version !== SETTINGS_VERSION;
  for (const key of AUTO_KEYS) settings[key] = migrateSize(key, stored?.[key], fixedSizes, phone);
  if (!LAYOUT_MODES.includes(stored?.layout)) {
    settings.layout = layoutBeforeModes(stored);
    settings.parallax = false;
    settings.bookCase = false;
  }
  for (const key of BOOK_TOGGLES)
    if (typeof settings[key] !== "boolean") settings[key] = DEFAULT_SETTINGS[key];
  settings.ownColors = storedOwnColors(stored?.ownColors);
  if (settings.theme === "own" ? !settings.ownColors : !Object.hasOwn(THEME_COLORS, settings.theme))
    settings.theme = DEFAULT_SETTINGS.theme;
  if (typeof settings.preset !== "string") settings.preset = null;
  if (!BOOK_COLORS.includes(settings.bookColors)) settings.bookColors = DEFAULT_SETTINGS.bookColors;
  const turn: unknown = stored?.pageTurn;
  if (turn === "flip") return { ...settings, pageTurn: "book3d" };
  if (typeof turn !== "string" || !PAGE_TURNS.includes(turn))
    return { ...settings, pageTurn: DEFAULT_SETTINGS.pageTurn };
  return settings;
}

export type SettingsChange = Partial<SavedSettings> | ((stored: SavedSettings) => Partial<SavedSettings>);

const parseSettings = (value: unknown) => migrateSettings(value as Record<string, unknown> | null);

const keepView = (shown: SavedSettings, stored: SavedSettings): SavedSettings => ({
  ...stored,
  view: shown.view,
});

export function applyChange(shown: SavedSettings, stored: SavedSettings, change: SettingsChange) {
  const patch = typeof change === "function" ? change(stored) : change;
  const next: SavedSettings = { ...stored, ...patch };
  return { stored: next, shown: patch.view ? next : keepView(shown, next) };
}

const withGiven = (settings: SavedSettings, given: string) =>
  migrateSettings({ ...settings, ...(JSON.parse(given) as Partial<SavedSettings>) });

type SettingsState = readonly [SavedSettings, (change: SettingsChange) => void];

export function useSettingsState(
  given?: Partial<SavedSettings>,
  onChange?: (settings: SavedSettings) => void,
): SettingsState {
  const givenJson = given && JSON.stringify(given);
  const hosted = givenJson !== undefined;
  const [stored, changeStored] = useStored(KEY, parseSettings, keepView);
  const [own, setOwn] = useState(() => withGiven(DEFAULT_SETTINGS, givenJson ?? "{}"));
  const latest = useRef(own);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (givenJson === undefined) return;
    latest.current = withGiven(latest.current, givenJson);
    setOwn(latest.current);
  }, [givenJson]);

  const update = useCallback(
    (change: SettingsChange) => {
      let shown = latest.current;
      if (hosted) {
        shown = applyChange(shown, shown, change).shown;
        latest.current = shown;
        setOwn(shown);
      } else {
        changeStored((before, saved) => {
          const next = applyChange(before, saved, change);
          shown = next.shown;
          return next;
        });
      }
      onChangeRef.current?.(shown);
    },
    [hosted, changeStored],
  );
  return [hosted ? own : stored, update];
}

export const SettingsContext = createContext<SettingsState | null>(null);

export function useSettings(): SettingsState {
  const own = useSettingsState();
  return useContext(SettingsContext) ?? own;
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

export const geometryOptions = (settings: ReaderSettings): GeometryOptions & { fontSize: number } => ({
  marginX: settings.marginX,
  marginY: settings.marginY,
  pageWidth: settings.pageWidth,
  spreadMode: settings.spreadMode,
  fontSize: textSizeRem(settings.scale) * ROOT_FONT_PX,
});

export function shownLimits(
  settings: ReaderSettings,
  stage: { width: number; height: number },
): MarginLimits {
  const { fontSize, ...options } = geometryOptions(settings);
  if (settings.view === "scroll")
    return scrollLimits(stage.width, stage.height, { columnWidth: settings.columnWidth, fontSize });
  const { pageWidth, pageHeight } = stagePage(stage.width, stage.height, { ...options, fontSize });
  return marginLimits(pageWidth, pageHeight, fontSize);
}

export const withinLimits = (settings: ReaderSettings, limits: MarginLimits): ReaderSettings => ({
  ...settings,
  marginX: Math.min(settings.marginX, limits.marginX),
  marginY: Math.min(settings.marginY, limits.marginY),
});

const FONT_STACKS: Record<FontFamily, string> = {
  serif: '"Literata", "Iowan Old Style", "Palatino Linotype", Georgia, serif',
  sans: '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif',
  book: '"Literata", serif',
  dyslexia: '"OpenDyslexic", "Comic Sans MS", sans-serif',
  mono: 'ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace',
  publisher: "inherit",
};

export const themeStyle = ({ theme, ownColors }: Pick<ReaderSettings, "theme" | "ownColors">) =>
  theme === "own" && ownColors ? ownColorsStyle(ownColors) : {};

export const ownTheme = ({
  theme,
  ownColors,
}: Pick<ReaderSettings, "theme" | "ownColors">): Pick<ReaderSettings, "theme" | "ownColors"> => ({
  theme: "own",
  ownColors: ownColors ?? THEME_COLORS[theme === "own" ? "light" : theme],
});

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
