export interface UpdateMoment {
  hash: string;
  readerOpen: boolean;
}

export const canApplyUpdate = ({ hash, readerOpen }: UpdateMoment) => !readerOpen && !hash.startsWith("#/read");

export function applyUpdateWhenSafe(update: () => void, moment: () => UpdateMoment): void {
  let done = false;
  const tryApply = () => {
    if (done || !canApplyUpdate(moment())) return;
    done = true;
    update();
  };
  window.addEventListener("hashchange", tryApply);
  document.addEventListener("visibilitychange", tryApply);
  tryApply();
}
