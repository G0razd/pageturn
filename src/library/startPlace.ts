import type { Location } from "../book/types.ts";

export interface StartPlace {
  start: Location;
  other?: Location;
}

const BEGINNING: Location = { unit: 0, progress: 0 };

const LINK_STEPS = 1000;

const isBeginning = ({ unit, progress }: Location) => unit === 0 && progress === 0;

const samePlace = (a: Location, b: Location) =>
  a.unit === b.unit && Math.round(a.progress * LINK_STEPS) === Math.round(b.progress * LINK_STEPS);

export function startPlace(
  read: { location?: Location; fraction?: number } | undefined,
  asked: Location | null | undefined,
): StartPlace {
  const saved = read?.location;
  if (!saved || read.fraction === 0 || isBeginning(saved)) return { start: asked ?? saved ?? BEGINNING };
  if (!asked || samePlace(saved, asked)) return { start: saved };
  return { start: saved, other: asked };
}

export const turnedPlace = (location: Location): Location | undefined =>
  isBeginning(location) ? undefined : location;
