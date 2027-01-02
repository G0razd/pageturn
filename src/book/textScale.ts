const DEFAULT_PX = 16;
const MIN_SCALE = 0.7;
const MAX_SCALE = 2;

const UNIT_PX: Record<string, number> = { px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 };

const KEYWORD_PX: Record<string, number> = {
  "xx-small": 9,
  "x-small": 10,
  small: 13,
  medium: 16,
  large: 18,
  "x-large": 24,
  "xx-large": 32,
};

function sizePx(size: string, parent: number, root: number): number {
  const value = size.trim().toLowerCase();
  if (value === "smaller") return parent / 1.2;
  if (value === "larger") return parent * 1.2;
  if (KEYWORD_PX[value]) return KEYWORD_PX[value];
  const [, number, unit = ""] = /^([\d.]+)(%|[a-z]+)$/.exec(value) ?? [];
  if (!number) return parent;
  if (unit === "%") return (parent * Number(number)) / 100;
  if (unit === "em") return parent * Number(number);
  if (unit === "rem") return root * Number(number);
  return UNIT_PX[unit] ? Number(number) * UNIT_PX[unit] : parent;
}

export interface TextSizes {
  textScale: number;
  rem: number;
}

export function textSizes(htmlSize: string, bodySize: string, textInRem: boolean): TextSizes {
  const root = sizePx(htmlSize, DEFAULT_PX, DEFAULT_PX);
  const body = sizePx(bodySize, root, root) / DEFAULT_PX;
  const rootOnlyScalesRem = textInRem && !bodySize && body < MIN_SCALE;
  const scale = rootOnlyScalesRem ? 1 : Math.min(MAX_SCALE, Math.max(MIN_SCALE, body));
  return { textScale: +scale.toFixed(2), rem: root / DEFAULT_PX / scale };
}
