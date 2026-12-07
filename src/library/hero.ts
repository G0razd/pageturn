import type { Location } from "../book/types.ts";
import { classifyDevice, type DeviceSignals } from "../perf/policy.ts";
import type { PageGeometry, PageMap } from "../reader/layout.ts";

export const SAMPLE = { url: "/samples/alice-in-wonderland.azw3", name: "alice-in-wonderland.azw3" };

const HERO_PAD_TOP = 42;
const HERO_PAD_BOTTOM = 38;
const HERO_MIN_PAD_X = 14;
const HERO_PAD_RATIO = 0.08;

export function heroGoesLive(signals: DeviceSignals): boolean {
  return classifyDevice({ ...signals, reducedMotion: false }) === "fast";
}

export function heroGeometry(width: number, height: number): PageGeometry {
  const spread = width > height;
  const pageWidth = Math.floor(spread ? width / 2 : width);
  const pageHeight = Math.floor(height);
  const padX = Math.round(Math.max(HERO_MIN_PAD_X, pageWidth * HERO_PAD_RATIO));
  return {
    pageWidth,
    pageHeight,
    spread,
    padX,
    padTop: HERO_PAD_TOP,
    padBottom: HERO_PAD_BOTTOM,
    contentWidth: pageWidth - padX * 2,
    contentHeight: pageHeight - HERO_PAD_TOP - HERO_PAD_BOTTOM,
    gap: padX * 2,
  };
}

export function heroLocation(index: number, map: PageMap): Location {
  const ref = map.ref(Math.min(index, map.total - 1));
  if (!ref) return { unit: 0, progress: 0 };
  return { unit: ref.unit, progress: (ref.page + 0.5) / (map.counts[ref.unit] ?? 1) };
}
