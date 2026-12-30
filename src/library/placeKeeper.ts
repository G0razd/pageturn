import type { Location } from "../book/types.ts";
import type { ReadPlace } from "./placeInBook.ts";
import { getEntry, isSamePlace, saveProgress } from "./store.ts";

export interface PlaceKeeper {
  save(location: Location, fraction: number, moved?: boolean): Promise<Location | undefined>;
  newer(): Promise<Location | undefined>;
}

export function placeKeeper(
  id: string,
  saved: Location | undefined,
  onFirstRefusal: () => void,
  units?: number,
  locate: (place: ReadPlace) => Location | undefined = ({ location }) => location,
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

  const jumpTo = (place: ReadPlace) => {
    known = place.location;
    jumps++;
    return locate(place);
  };

  return {
    save(location, fraction, moved) {
      const jumpsBefore = jumps;
      return inTurn(async () => {
        if (jumps !== jumpsBefore) return undefined;
        try {
          const newer = await saveProgress(id, location, fraction, known, units, moved);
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
        const stored = await getEntry(id).catch(() => undefined);
        return stored?.location && !isSamePlace(stored.location, known) ? jumpTo(stored) : undefined;
      }),
  };
}
