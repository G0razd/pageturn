export const canApplyUpdate = (hash: string, readerOpen: boolean) =>
  !readerOpen && !/^#\/(?:read|convert)/.test(hash);

const IN_USE = "pageturn-in-use:";

export function holdInUse(locks: LockManager | undefined = navigator.locks): () => void {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  locks?.request(`${IN_USE}${crypto.randomUUID()}`, () => held).catch(() => undefined);
  return release;
}

async function noTabInUse(locks: LockManager): Promise<void> {
  const { held = [] } = await locks.query();
  const inUse = held.flatMap(({ name }) => (name?.startsWith(IN_USE) ? [name] : []));
  if (!inUse.length) return;
  await Promise.all(inUse.map((name) => locks.request(name, () => undefined)));
  return noTabInUse(locks);
}

const VIEW_SETTLED_MS = 300;

const thisTabIsFree = () =>
  canApplyUpdate(window.location.hash, document.querySelector(".pt-reader") !== null);

export function applyUpdateOnReturn(
  update: () => void,
  locks: LockManager | undefined = navigator.locks,
): void {
  let waiting = false;
  const apply = () => {
    waiting = false;
    if (!thisTabIsFree()) return;
    window.removeEventListener("hashchange", onHashChange);
    update();
  };
  const tryApply = () => {
    if (waiting || !thisTabIsFree()) return;
    if (!locks) return apply();
    waiting = true;
    void noTabInUse(locks).then(apply, apply);
  };
  const onHashChange = () => setTimeout(tryApply, VIEW_SETTLED_MS);
  window.addEventListener("hashchange", onHashChange);
}
