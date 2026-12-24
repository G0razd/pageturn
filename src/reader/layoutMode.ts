import type { ReaderSettings } from "./settings.ts";

export type LayoutMode = "original" | "fit" | "custom";

export const LAYOUT_MODES: readonly unknown[] = ["original", "fit", "custom"] satisfies LayoutMode[];

export const FIT_LAYOUT = {
  font: "serif",
  scale: 1,
  lineHeight: 1.6,
  justify: true,
  hyphenate: true,
  paragraphSpacing: 0.7,
  wordSpacing: 0,
  marginX: 28,
  marginY: 48,
  pageWidth: 760,
  columnWidth: 40,
  spreadMode: "auto",
} satisfies Partial<ReaderSettings>;

export type LayoutKey = keyof typeof FIT_LAYOUT;
type LayoutValues = Pick<ReaderSettings, LayoutKey>;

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

function layoutValues(settings: ReaderSettings, bookScale: number): LayoutValues {
  switch (settings.layout) {
    case "original":
      return { ...ORIGINAL_LAYOUT, scale: bookScale };
    case "fit":
      return FIT_LAYOUT;
    case "custom":
      return Object.fromEntries(LAYOUT_KEYS.map((key) => [key, settings[key]])) as unknown as LayoutValues;
  }
}

export const shownSettings = (settings: ReaderSettings, bookScale = 1): ReaderSettings => ({
  ...settings,
  ...layoutValues(settings, bookScale),
});

export function settingsPatch(
  settings: ReaderSettings,
  change: Partial<ReaderSettings>,
  bookScale = 1,
): Partial<ReaderSettings> {
  if (change.layout || settings.layout === "custom" || !Object.keys(change).some(isLayoutKey)) return change;
  return { ...layoutValues(settings, bookScale), ...change, layout: "custom" };
}

export const layoutBeforeModes = (stored: Record<string, unknown> | null): LayoutMode =>
  LAYOUT_KEYS.some((key) => stored?.[key] !== undefined && stored[key] !== FIT_LAYOUT[key])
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
