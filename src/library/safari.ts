export type ForgettingSafari = "phone" | "mac";

export interface Visit {
  userAgent: string;
  maxTouchPoints: number;
  installed: boolean;
  brave: boolean;
}

const SAFARI =
  /^Mozilla\/5\.0 \((iPhone|iPad|iPod|Macintosh)\b[^)]*\) AppleWebKit\/[\d.]+ \(KHTML, like Gecko\) Version\/[\d.]+ (?:Mobile\/\w+ )?Safari\/[\d.]+$/;

export function forgettingSafari({
  userAgent,
  maxTouchPoints,
  installed,
  brave,
}: Visit): ForgettingSafari | null {
  const device = SAFARI.exec(userAgent)?.[1];
  if (!device || installed || brave) return null;
  return device === "Macintosh" && maxTouchPoints === 0 ? "mac" : "phone";
}

function isInstalled() {
  if ("standalone" in navigator && navigator.standalone === true) return true;
  try {
    return window.matchMedia("(display-mode: standalone)").matches;
  } catch {
    return false;
  }
}

export const thisVisit = (): Visit => ({
  userAgent: navigator.userAgent,
  maxTouchPoints: navigator.maxTouchPoints,
  installed: isInstalled(),
  brave: "brave" in navigator,
});
