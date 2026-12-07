export type DeviceClass = "fast" | "slow";
export type PerformanceSetting = "auto" | "smooth" | "light";
export type PageTurn = "auto" | "curl" | "book3d" | "slide" | "none";
export type TurnStyle = Exclude<PageTurn, "auto">;

export interface DeviceSignals {
  cores?: number;
  memoryGb?: number;
  saveData?: boolean;
  reducedMotion?: boolean;
}

export interface FlipWindow {
  behind: number;
  ahead: number;
  keep: number;
}

const SLOW_CORES = 4;
const SLOW_MEMORY_GB = 4;
const SLOW_MEDIAN_FRAME_MS = 24;
const DROPPED_FRAME_MS = 34;
const DROPPED_SHARE = 0.3;
const MIN_FRAMES = 6;
const MAX_PIXEL_RATIO = 2.5;
const LIGHT_PIXEL_RATIO = { min: 1.5, max: 2 };

export function classifyDevice(signals: DeviceSignals): DeviceClass {
  if (signals.saveData || signals.reducedMotion) return "slow";
  if (signals.cores !== undefined && signals.cores <= SLOW_CORES) return "slow";
  if (signals.memoryGb !== undefined && signals.memoryGb <= SLOW_MEMORY_GB) return "slow";
  return "fast";
}

export function classifyFrames(frameTimes: number[]): DeviceClass {
  if (frameTimes.length < MIN_FRAMES) return "fast";
  const sorted = [...frameTimes].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  const dropped = frameTimes.filter((time) => time > DROPPED_FRAME_MS).length;
  return median > SLOW_MEDIAN_FRAME_MS || dropped / frameTimes.length >= DROPPED_SHARE ? "slow" : "fast";
}

export function isLight(setting: PerformanceSetting, device: DeviceClass): boolean {
  return setting === "light" || (setting === "auto" && device === "slow");
}

export function flipWindow(light: boolean): FlipWindow {
  return light ? { behind: 1, ahead: 2, keep: 6 } : { behind: 3, ahead: 6, keep: 14 };
}

export function pdfPixelRatio(devicePixelRatio: number, light: boolean): number {
  if (light) return Math.min(LIGHT_PIXEL_RATIO.max, Math.max(LIGHT_PIXEL_RATIO.min, devicePixelRatio));
  return Math.min(MAX_PIXEL_RATIO, devicePixelRatio * 1.5);
}

export function paginationYieldEvery(light: boolean): number {
  return light ? 1 : 4;
}

export function effectiveTurn(turn: PageTurn, light: boolean, reducedMotion = false): TurnStyle {
  if (turn === "auto") return reducedMotion ? "none" : light ? "slide" : "curl";
  return light && (turn === "curl" || turn === "book3d") ? "slide" : turn;
}
