import { useCallback, useState } from "react";

export type Theme = "light" | "sepia" | "dark";
type ViewMode = "book" | "scroll";
type FontFamily = "serif" | "sans";

export interface ReaderSettings {
  theme: Theme;
  font: FontFamily;
  scale: number;
  lineHeight: number;
  justify: boolean;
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

const DEFAULT_SETTINGS: ReaderSettings = {
  theme: prefersDark() ? "dark" : "light",
  font: "serif",
  scale: 1,
  lineHeight: 1.6,
  justify: true,
  view: "book",
};

function load(): ReaderSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<ReaderSettings> | null;
    return { ...DEFAULT_SETTINGS, ...stored };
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
  `${settings.font}|${settings.scale}|${settings.lineHeight}|${settings.justify}`;

const FONT_STACKS: Record<FontFamily, string> = {
  serif: '"Literata", "Iowan Old Style", "Palatino Linotype", Georgia, serif',
  sans: '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif',
};

export function typographyStyle(settings: ReaderSettings): Record<string, string> {
  return {
    "--pt-font": FONT_STACKS[settings.font],
    "--pt-font-size": `${(1.06 * settings.scale).toFixed(3)}rem`,
    "--pt-line": String(settings.lineHeight),
    "--pt-align": settings.justify ? "justify" : "start",
  };
}
