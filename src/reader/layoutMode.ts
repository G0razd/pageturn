import { AUTO, AUTO_KEYS, autoLayout, DEFAULT_SCREEN, type Screen } from "./autoLayout.ts";
import type { ReaderSettings, SavedSettings } from "./settings.ts";

export type LayoutMode = "original" | "fit" | "custom";

export const LAYOUT_MODES: readonly unknown[] = ["original", "fit", "custom"] satisfies LayoutMode[];

export const FIT_LAYOUT = {
  font: "serif",
  scale: AUTO,
  lineHeight: 1.6,
  justify: true,
  hyphenate: true,
  paragraphSpacing: 0.7,
  wordSpacing: 0,
  marginX: AUTO,
  marginY: AUTO,
  pageWidth: AUTO,
  columnWidth: AUTO,
  spreadMode: "auto",
} satisfies Partial<SavedSettings>;

export type LayoutKey = keyof typeof FIT_LAYOUT;
type LayoutValues = Pick<SavedSettings, LayoutKey>;

const ORIGINAL_LAYOUT: LayoutValues = {
  ...FIT_LAYOUT,
  font: "publisher",
  lineHeight: 1.4,
  justify: false,
  hyphenate: false,
  paragraphSpacing: 1,
};

const LAYOUT_KEYS = Object.keys(FIT_LAYOUT) as LayoutKey[];

export const isLayoutKey = (key: string): key is LayoutKey => Object.hasOwn(FIT_LAYOUT, key);

const round2 = (value: number) => +value.toFixed(2);

function layoutValues(settings: SavedSettings): LayoutValues {
  switch (settings.layout) {
    case "original":
      return ORIGINAL_LAYOUT;
    case "fit":
      return FIT_LAYOUT;
    case "custom":
      return Object.fromEntries(LAYOUT_KEYS.map((key) => [key, settings[key]])) as unknown as LayoutValues;
  }
}

export function resolveAuto(
  settings: SavedSettings,
  screen: Screen = DEFAULT_SCREEN,
  bookScale = 1,
): ReaderSettings {
  const automatic = autoLayout(screen);
  automatic.scale = round2(automatic.scale * bookScale);
  const chosen = AUTO_KEYS.map((key) => {
    const value = settings[key];
    return [key, value === AUTO ? automatic[key] : value];
  });
  return { ...settings, ...(Object.fromEntries(chosen) as typeof automatic) };
}

export const shownSettings = (
  settings: SavedSettings,
  bookScale = 1,
  screen: Screen = DEFAULT_SCREEN,
): ReaderSettings =>
  resolveAuto({ ...settings, ...layoutValues(settings) }, screen, settings.layout === "fit" ? 1 : bookScale);

export function settingsPatch(
  settings: SavedSettings,
  change: Partial<SavedSettings>,
  bookScale = 1,
  screen: Screen = DEFAULT_SCREEN,
): Partial<SavedSettings> {
  if (change.layout || settings.layout === "custom" || !Object.keys(change).some(isLayoutKey)) return change;
  const values = layoutValues(settings);
  const scale = settings.layout === "fit" && bookScale !== 1 ? autoLayout(screen).scale : values.scale;
  return { ...values, scale, ...change, layout: "custom" };
}

export const FIXED_DEFAULTS = {
  scale: 1,
  marginX: 28,
  marginY: 48,
  pageWidth: 760,
  columnWidth: 40,
} satisfies Partial<ReaderSettings>;

const OLD_LAYOUT: Record<LayoutKey, unknown> = { ...FIT_LAYOUT, ...FIXED_DEFAULTS };

export const layoutBeforeModes = (stored: Record<string, unknown> | null): LayoutMode =>
  LAYOUT_KEYS.some((key) => stored?.[key] !== undefined && stored[key] !== OLD_LAYOUT[key])
    ? "custom"
    : "original";

export function bookTypeCss(
  { fontCss = "", lineCss = "" }: { fontCss?: string; lineCss?: string },
  { layout, font }: Pick<ReaderSettings, "layout" | "font">,
): string {
  return [font === "publisher" ? fontCss : "", layout === "original" ? lineCss : ""]
    .filter(Boolean)
    .join("\n");
}
