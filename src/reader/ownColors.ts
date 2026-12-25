import { blend, contrastRatio, luminance, type Rgba } from "./contrast.ts";

export interface OwnColors {
  background: string;
  text: string;
}

export const THEME_COLORS = {
  light: { background: "#fdfaf4", text: "#23201b" },
  sepia: { background: "#f5ead3", text: "#3b2d1e" },
  dark: { background: "#1e1d1b", text: "#d9d3c7" },
  black: { background: "#000000", text: "#b4b4b4" },
  contrast: { background: "#ffffff", text: "#000000" },
} satisfies Record<string, OwnColors>;

const HEX_COLOR = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i;
const MIN_TEXT_CONTRAST = 4.5;
const MIN_ACCENT_CONTRAST = 3;
const DARK_LUMINANCE = 0.18;
const HIGHLIGHT = "#e07a3f";
const ACCENTS = ["#c8642d", HIGHLIGHT];
const MIN_MARK_CONTRAST = 1.2;
const SOFT_SHARES = [0.7, 0.8, 0.9];
const BLACK = "#000000";
const WHITE = "#ffffff";

function parseHex(value: string): Rgba {
  const match = HEX_COLOR.exec(value)!;
  return [parseInt(match[1]!, 16), parseInt(match[2]!, 16), parseInt(match[3]!, 16), 1];
}

const isHex = (value: unknown) => typeof value === "string" && HEX_COLOR.test(value);

export function storedOwnColors(value: unknown): OwnColors | null {
  if (!value || typeof value !== "object") return null;
  const { background, text } = value as Record<string, unknown>;
  return isHex(background) && isHex(text) ? { background: `${background}`, text: `${text}` } : null;
}

const contrast = (first: string, second: string) => contrastRatio(parseHex(first), parseHex(second));

export const isHardToRead = ({ background, text }: OwnColors) =>
  contrast(background, text) < MIN_TEXT_CONTRAST;

export const withReadableText = ({ background }: OwnColors): OwnColors => ({
  background,
  text: contrast(background, BLACK) >= contrast(background, WHITE) ? BLACK : WHITE,
});

const blended = (top: string, share: number, under: string): Rgba => {
  const [red, green, blue] = parseHex(top);
  const [mixedRed, mixedGreen, mixedBlue] = blend([red, green, blue, share], parseHex(under));
  return [Math.round(mixedRed), Math.round(mixedGreen), Math.round(mixedBlue), 1];
};

const opaque = (color: Rgba) => `rgb(${color.slice(0, 3).join(", ")})`;

const mix = (top: string, share: number, under: string) => opaque(blended(top, share, under));

const faded = (color: string, alpha: number) => `rgba(${parseHex(color).slice(0, 3).join(", ")}, ${alpha})`;

function softInk(ink: string, background: string): string {
  const readable = SOFT_SHARES.map((share) => blended(ink, share, background)).find(
    (color) => contrastRatio(color, parseHex(background)) >= MIN_TEXT_CONTRAST,
  );
  return readable ? opaque(readable) : ink;
}

function highlight(ink: string, background: string, alpha: number): string {
  const mark = blended(HIGHLIGHT, alpha, background);
  return contrastRatio(mark, parseHex(background)) >= MIN_MARK_CONTRAST
    ? faded(HIGHLIGHT, alpha)
    : faded(ink, 0.25);
}

export function ownColorsStyle(colors: OwnColors): Record<string, string> {
  const { background, text } = colors;
  const dark = luminance(parseHex(background)) < DARK_LUMINANCE;
  const ink = isHardToRead(colors) ? withReadableText(colors).text : text;
  const soft = softInk(ink, background);
  const accent = ACCENTS.find((color) => contrast(color, background) >= MIN_ACCENT_CONTRAST) ?? ink;
  return {
    "--paper": background,
    "--ink": text,
    "--ink-soft": soft,
    "--desk": mix(BLACK, dark ? 0.4 : 0.1, background),
    "--chrome": faded(background, 0.9),
    "--chrome-ink": ink,
    "--text": ink,
    "--muted": soft,
    "--surface": background,
    "--surface-2": mix(ink, 0.08, background),
    "--line": faded(ink, 0.12),
    "--spine": background === BLACK ? faded(WHITE, 0.06) : faded(BLACK, dark ? 0.5 : 0.18),
    "--accent": accent,
    "--accent-ink": withReadableText({ background: accent, text }).text,
    "--pt-link": accent,
    "--pt-highlight": highlight(ink, background, dark ? 0.5 : 0.4),
    colorScheme: dark ? "dark" : "light",
  };
}
