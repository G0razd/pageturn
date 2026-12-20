export const canApplyUpdate = (hash: string, readerOpen: boolean) =>
  !readerOpen && !/^#\/(?:read|convert)/.test(hash);

const VIEW_SETTLED_MS = 300;

export function applyUpdateOnReturn(update: () => void): void {
  const tryApply = () => {
    if (!canApplyUpdate(window.location.hash, document.querySelector(".pt-reader") !== null)) return;
    window.removeEventListener("hashchange", onHashChange);
    update();
  };
  const onHashChange = () => setTimeout(tryApply, VIEW_SETTLED_MS);
  window.addEventListener("hashchange", onHashChange);
}
