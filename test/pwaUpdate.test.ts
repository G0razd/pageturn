// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyUpdateOnReturn, canApplyUpdate, holdInUse } from "../src/pwaUpdate.ts";

describe("canApplyUpdate", () => {
  it("updates in the library and on the home page", () => {
    expect(canApplyUpdate("#/library", false)).toBe(true);
    expect(canApplyUpdate("", false)).toBe(true);
  });

  it("waits while a book is open or opening", () => {
    expect(canApplyUpdate("#/read/abc", false)).toBe(false);
    expect(canApplyUpdate("#/library", true)).toBe(false);
  });

  it("waits while the converter is open", () => {
    expect(canApplyUpdate("#/convert?to=epub", false)).toBe(false);
  });
});

function browserLocks() {
  const queues = new Map<string, Promise<unknown>>();
  const held: { name: string; free(): void }[] = [];
  const locks = {
    request(name: string, task: () => unknown) {
      const turn = (queues.get(name) ?? Promise.resolve()).then(
        () =>
          new Promise<void>((resolve) => {
            const lock = { name, free: resolve };
            held.push(lock);
            void Promise.resolve(task()).then(() => resolve());
          }),
      );
      const done = turn.then(() => {
        held.splice(
          held.findIndex((lock) => lock.name === name),
          1,
        );
      });
      queues.set(name, done);
      return done;
    },
    query: () => Promise.resolve({ held: held.map(({ name }) => ({ name })), pending: [] }),
  };
  return {
    locks: locks as unknown as LockManager,
    closeTabs: () => held.forEach(({ free }) => free()),
  };
}

describe("applyUpdateOnReturn", () => {
  const goTo = (hash: string) => {
    window.history.replaceState(null, "", hash);
    window.dispatchEvent(new Event("hashchange"));
    vi.advanceTimersByTime(1000);
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("leaves the open page alone, then updates once on the way back to the library", () => {
    const update = vi.fn();
    document.body.innerHTML = '<div class="pt-reader"></div>';
    applyUpdateOnReturn(update);
    document.dispatchEvent(new Event("visibilitychange"));
    goTo("#/read/abc");
    expect(update).toHaveBeenCalledTimes(0);
    document.body.innerHTML = "";
    goTo("#/library");
    goTo("#/");
    expect(update).toHaveBeenCalledTimes(1);
  });

  const settle = () => vi.advanceTimersByTimeAsync(1000);

  it("waits for a book or a conversion in another tab, then updates without another move", async () => {
    const update = vi.fn();
    const { locks } = browserLocks();
    const closeBook = holdInUse(locks);
    const closeConverter = holdInUse(locks);
    await settle();
    applyUpdateOnReturn(update, locks);
    goTo("#/library");
    await settle();
    expect(update).toHaveBeenCalledTimes(0);
    closeBook();
    await settle();
    expect(update).toHaveBeenCalledTimes(0);
    closeConverter();
    await settle();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("waits for a book opened while it was already waiting", async () => {
    const update = vi.fn();
    const { locks } = browserLocks();
    const closeFirst = holdInUse(locks);
    await settle();
    applyUpdateOnReturn(update, locks);
    goTo("#/library");
    await settle();
    const closeSecond = holdInUse(locks);
    await settle();
    closeFirst();
    await settle();
    expect(update).toHaveBeenCalledTimes(0);
    closeSecond();
    await settle();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("does not wait for a tab that was closed in the middle of a book", async () => {
    const update = vi.fn();
    const { locks, closeTabs } = browserLocks();
    holdInUse(locks);
    await settle();
    applyUpdateOnReturn(update, locks);
    goTo("#/library");
    await settle();
    expect(update).toHaveBeenCalledTimes(0);
    closeTabs();
    await settle();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("updates when the browser does not answer which tabs are in use", async () => {
    const update = vi.fn();
    const { locks } = browserLocks();
    locks.query = () => Promise.reject(new Error("InvalidStateError"));
    applyUpdateOnReturn(update, locks);
    goTo("#/library");
    await settle();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("leaves this tab alone when a book was opened in it while it waited", async () => {
    const update = vi.fn();
    const { locks } = browserLocks();
    const closeOther = holdInUse(locks);
    await settle();
    applyUpdateOnReturn(update, locks);
    goTo("#/library");
    await settle();
    goTo("#/read/abc");
    closeOther();
    await settle();
    expect(update).toHaveBeenCalledTimes(0);
    goTo("#/library");
    await settle();
    expect(update).toHaveBeenCalledTimes(1);
  });
});
