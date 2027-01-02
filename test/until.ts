import { act } from "react";

const LONGEST_WAIT_MS = 4000;
const realSetTimeout = globalThis.setTimeout;

export const flushEvents = () => act(() => new Promise<void>((resolve) => realSetTimeout(resolve, 0)));

export async function until(check: () => void, longestWaitMs = LONGEST_WAIT_MS) {
  const giveUpAt = performance.now() + longestWaitMs;
  for (;;) {
    await flushEvents();
    try {
      check();
      break;
    } catch (failure) {
      if (performance.now() > giveUpAt) throw failure;
    }
  }
  await flushEvents();
  check();
}
