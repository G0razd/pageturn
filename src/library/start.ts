import { LIBRARY_HASH } from "./shelf.ts";

export const HOME_HASH = "#/home";

export type StartView = "home" | "library";

export function startView(hash: string, returning: boolean): StartView {
  if (hash === LIBRARY_HASH) return "library";
  if (hash === HOME_HASH) return "home";
  return returning ? "library" : "home";
}

export function isDeepLink(hash: string, search: string) {
  if (/^#\/(?:read\/.|convert(?:\?|$)|open\?)/.test(hash)) return true;
  return new URLSearchParams(search).has("url");
}

const RETURNING_KEY = "pageturn-returning";

export function isReturning() {
  try {
    return localStorage.getItem(RETURNING_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberReturning() {
  try {
    localStorage.setItem(RETURNING_KEY, "1");
  } catch {
    return;
  }
}

const SPLASH_MS = 650;

export const splashRemaining = (sinceStart: number, reducedMotion: boolean, deepLink: boolean) =>
  reducedMotion || deepLink ? 0 : Math.max(0, SPLASH_MS - sinceStart);
