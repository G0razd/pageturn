import type { Plugin } from "vite";

export const appMapsFolder: string;
export const characterMapsCache: {
  urlPattern: RegExp;
  handler: "CacheFirst";
  options: { cacheName: string };
};
export function characterMaps(target?: string): Plugin;
