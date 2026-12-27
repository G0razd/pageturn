import { shownSettings } from "../reader/layoutMode.ts";
import { DEFAULT_SETTINGS, typographyStyle, type SavedSettings } from "../reader/settings.ts";

export type PaperSize = "a4" | "letter" | "a5" | "6x9";
export type PrintMargins = "normal" | "narrow";

export interface PrintOptions {
  paper: PaperSize;
  margins: PrintMargins;
  header: boolean;
  footer: boolean;
  toc: boolean;
}

export interface PrintTypography {
  font: string;
  lineHeight: number;
  paragraphSpacing: number;
  justify: boolean;
  hyphenate: boolean;
}

export interface PrintSetup {
  options: PrintOptions;
  typography: PrintTypography;
}

export interface PageGeometry {
  width: number;
  height: number;
  top: number;
  inner: number;
  outer: number;
  bottom: number;
  fontSize: number;
}

export const PAPER_SIZES: PaperSize[] = ["a4", "letter", "a5", "6x9"];
export const PRINT_MARGINS: PrintMargins[] = ["normal", "narrow"];

const PAPER_MM: Record<PaperSize, { width: number; height: number }> = {
  a4: { width: 210, height: 297 },
  letter: { width: 215.9, height: 279.4 },
  a5: { width: 148, height: 210 },
  "6x9": { width: 152.4, height: 228.6 },
};

type MarginSet = [top: number, inner: number, outer: number, bottom: number];

const MARGINS_MM: Record<PrintMargins, { large: MarginSet; small: MarginSet }> = {
  normal: { large: [24, 24, 20, 24], small: [22, 22, 18, 22] },
  narrow: { large: [18, 17, 14, 18], small: [16, 15, 12, 16] },
};

const SMALL_PAPER_WIDTH = 160;

const LETTER_REGIONS = new Set([
  "US",
  "CA",
  "MX",
  "PH",
  "PR",
  "CL",
  "CO",
  "VE",
  "GT",
  "CR",
  "PA",
  "DO",
  "SV",
]);

const STORAGE_KEY = "pageturn-print";

export const isPicturesOnly = (format: string | null | undefined) => format === "cbz" || format === "djvu";

export function defaultPaper(languages: readonly string[]): PaperSize {
  const region = languages[0]
    ?.split(/[-_]/)
    .slice(1)
    .find((part) => /^[a-z]{2}$/i.test(part))
    ?.toUpperCase();
  return region && LETTER_REGIONS.has(region) ? "letter" : "a4";
}

function defaultPrintOptions(languages: readonly string[]): PrintOptions {
  return { paper: defaultPaper(languages), margins: "normal", header: true, footer: true, toc: true };
}

export function pageGeometry({ paper, margins }: Pick<PrintOptions, "paper" | "margins">): PageGeometry {
  const { width, height } = PAPER_MM[paper];
  const small = width < SMALL_PAPER_WIDTH;
  const [top, inner, outer, bottom] = MARGINS_MM[margins][small ? "small" : "large"];
  return { width, height, top, inner, outer, bottom, fontSize: small ? 10 : 11 };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function printTypography(saved: SavedSettings): PrintTypography {
  const settings = shownSettings({ ...saved, layout: saved.layout === "custom" ? "custom" : "fit" });
  return {
    font: typographyStyle(settings)["--pt-font"] ?? "serif",
    lineHeight: clamp(settings.lineHeight, 1.25, 1.8),
    paragraphSpacing: clamp(settings.paragraphSpacing, 0, 1.2),
    justify: settings.justify,
    hyphenate: settings.hyphenate,
  };
}

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  values.includes(value as T);

export function parsePrintOptions(stored: unknown, fallback: PrintOptions): PrintOptions {
  const value = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const flag = (key: "header" | "footer" | "toc") =>
    typeof value[key] === "boolean" ? (value[key] as boolean) : fallback[key];
  return {
    paper: isOneOf(PAPER_SIZES, value.paper) ? value.paper : fallback.paper,
    margins: isOneOf(PRINT_MARGINS, value.margins) ? value.margins : fallback.margins,
    header: flag("header"),
    footer: flag("footer"),
    toc: flag("toc"),
  };
}

const browserLanguages = (): readonly string[] =>
  typeof navigator === "undefined"
    ? []
    : navigator.languages?.length
      ? navigator.languages
      : [navigator.language];

interface StoredSetup {
  options?: unknown;
  typography?: PrintTypography;
}

function readStored(): StoredSetup {
  try {
    return (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as StoredSetup | null) ?? {};
  } catch {
    return {};
  }
}

export function loadPrintOptions(): PrintOptions {
  return parsePrintOptions(readStored().options, defaultPrintOptions(browserLanguages()));
}

export function loadPrintSetup(): PrintSetup {
  const stored = readStored();
  return {
    options: parsePrintOptions(stored.options, defaultPrintOptions(browserLanguages())),
    typography: stored.typography ?? printTypography(DEFAULT_SETTINGS),
  };
}

export function savePrintSetup(setup: PrintSetup) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(setup));
  } catch {
    return;
  }
}
