export type Rgba = readonly [red: number, green: number, blue: number, alpha: number];

const MIN_CONTRAST = 3;

const RGB_COLOR = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i;

export function parseColor(computed: string): Rgba | null {
  const match = RGB_COLOR.exec(computed.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4] ?? 1)];
}

export function blend(top: Rgba, under: Rgba): Rgba {
  const [red, green, blue, alpha] = top;
  const mix = (above: number, below: number) => above * alpha + below * (1 - alpha);
  return [mix(red, under[0]), mix(green, under[1]), mix(blue, under[2]), alpha + under[3] * (1 - alpha)];
}

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

const channelOf = (light: number) =>
  255 * (light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055);

export function mapLight([red, green, blue, alpha]: Rgba, map: (light: number) => number): Rgba {
  const change = (channel: number) => Math.round(channelOf(map(linear(channel))));
  return [change(red), change(green), change(blue), alpha];
}

export const luminance = ([red, green, blue]: Rgba) =>
  0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);

export function contrastRatio(first: Rgba, second: Rgba): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export const isReadable = (ink: Rgba, backdrop: Rgba) =>
  contrastRatio(blend(ink, backdrop), backdrop) >= MIN_CONTRAST;
