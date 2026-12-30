import type { Location } from "../book/types.ts";
import { getEntry, isSamePlace, saveProgress } from "./store.ts";

export interface PlaceKeeper {
  save(location: Location, fraction: number): Promise<Location | undefined>;
  newer(): Promise<Location | undefined>;
}

export function placeKeeper(
  id: string,
  saved: Location | undefined,
  onFirstRefusal: () => void,
  units?: number,
): PlaceKeeper {
  let known = saved;
  let jumps = 0;
  let refused = false;
  let queue: Promise<unknown> = Promise.resolve();

  const inTurn = (task: () => Promise<Location | undefined>) => {
    const turn = queue.then(task);
    queue = turn.catch(() => undefined);
    return turn;
  };

  const jumpTo = (place: Location) => {
    known = place;
    jumps++;
    return place;
  };

  return {
    save(location, fraction) {
      const jumpsBefore = jumps;
      return inTurn(async () => {
        if (jumps !== jumpsBefore) return undefined;
        try {
          const newer = await saveProgress(id, location, fraction, known, units);
          if (newer) return jumpTo(newer);
          known = location;
        } catch {
          if (!refused) onFirstRefusal();
          refused = true;
        }
        return undefined;
      });
    },
    newer: () =>
      inTurn(async () => {
        const stored = (await getEntry(id).catch(() => undefined))?.location;
        return stored && !isSamePlace(stored, known) ? jumpTo(stored) : undefined;
      }),
  };
}
