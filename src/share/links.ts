import type { Location } from "../book/types.ts";
import { parseHttpUrl } from "../remote/allowedUrl.ts";

export interface LaunchParams {
  url: string | null;
  at: Location | null;
  embed: boolean;
}

const MAX_PROGRESS = 1000;

const parseAt = (value: string | null): Location | null => {
  const match = /^(\d{1,6})\.(\d{1,4})$/.exec(value ?? "");
  if (!match) return null;
  return { unit: Number(match[1]), progress: Math.min(Number(match[2]), MAX_PROGRESS) / MAX_PROGRESS };
};

const hashParams = (hash: string) => {
  const query = /^#\/open\?(.*)$/.exec(hash)?.[1];
  return query === undefined ? null : new URLSearchParams(query);
};

export function parseLaunchParams(search: string, hash: string): LaunchParams | null {
  if (hash.startsWith("#/read/")) return null;
  const params = hashParams(hash) ?? new URLSearchParams(search);
  const address = params.get("url");
  if (address === null) return null;
  return {
    url: parseHttpUrl(address)?.href ?? null,
    at: parseAt(params.get("at")),
    embed: params.get("embed") === "1",
  };
}

export function parseLaunchTarget(target: string | null | undefined, origin: string): LaunchParams | null {
  const address = parseHttpUrl(target ?? "");
  return address?.origin === origin ? parseLaunchParams(address.search, address.hash) : null;
}

export const isSameLink = (one: LaunchParams | null, other: LaunchParams) =>
  one?.url === other.url && one.at?.unit === other.at?.unit && one.at?.progress === other.at?.progress;

export const addressWithoutLink = (pathname: string, hash: string) =>
  hashParams(hash) ? pathname : `${pathname}${hash}`;

export function buildShareUrl(origin: string, sourceUrl: string, location?: Location) {
  const base = `${origin}/?url=${encodeURIComponent(sourceUrl)}`;
  if (!location) return base;
  return `${base}&at=${location.unit}.${Math.round(location.progress * MAX_PROGRESS)}`;
}

export const buildEmbedUrl = (origin: string, sourceUrl: string) =>
  `${origin}/?url=${encodeURIComponent(sourceUrl)}&embed=1`;

const escapeAttribute = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const buildEmbedCode = (origin: string, sourceUrl: string, title: string) =>
  `<iframe src="${escapeAttribute(buildEmbedUrl(origin, sourceUrl))}" style="width:100%;height:600px;border:0" allow="fullscreen; clipboard-write" loading="lazy" title="${escapeAttribute(title)}"></iframe>`;
