import type { Location } from "../book/types.ts";
import { classifyDevice, type DeviceSignals } from "../perf/policy.ts";
import { pageGeometry, type PageGeometry, type PageMap } from "../reader/layout.ts";
import type { Size } from "../reader/useElementSize.ts";

export const SAMPLE = { url: "/samples/alice-in-wonderland.azw3", name: "alice-in-wonderland.azw3" };

const HERO_PAGE_HEIGHT = 760;
const HERO_SPREAD_WIDTH = 1100;
const HERO_SINGLE_WIDTH = 620;
const HERO_FRAME_MARGIN = 30;

export function heroGoesLive(signals: DeviceSignals): boolean {
  return classifyDevice({ ...signals, reducedMotion: false }) === "fast";
}

export function heroGeometry(spread: boolean): PageGeometry {
  return pageGeometry(spread ? HERO_SPREAD_WIDTH : HERO_SINGLE_WIDTH, HERO_PAGE_HEIGHT);
}

export function heroFrame(geometry: PageGeometry): Size {
  const pages = geometry.spread ? 2 : 1;
  return {
    width: geometry.pageWidth * pages + HERO_FRAME_MARGIN * 2,
    height: geometry.pageHeight + HERO_FRAME_MARGIN * 2,
  };
}

export function heroScale(stage: Size, frame: Size): number {
  return Math.min(stage.width / frame.width, stage.height / frame.height);
}

export function heroLocation(index: number, map: PageMap): Location {
  const ref = map.ref(Math.min(index, map.total - 1));
  if (!ref) return { unit: 0, progress: 0 };
  return { unit: ref.unit, progress: (ref.page + 0.5) / (map.counts[ref.unit] ?? 1) };
}
