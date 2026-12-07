export const CONVERT_TARGETS = ["epub", "pdf", "txt", "md", "html"] as const;

export type ConvertTarget = (typeof CONVERT_TARGETS)[number];

export interface ConvertRoute {
  from: string | null;
  to: ConvertTarget | null;
}

export const CONVERT_HASH = "#/convert";

const SOURCE_EXTENSION = /^[a-z0-9]{2,5}$/;

export function parseConvertRoute(hash: string): ConvertRoute | null {
  const split = hash.indexOf("?");
  const path = split === -1 ? hash : hash.slice(0, split);
  if (path !== CONVERT_HASH && path !== `${CONVERT_HASH}/`) return null;
  const params = new URLSearchParams(split === -1 ? "" : hash.slice(split + 1));
  const from = params.get("from")?.toLowerCase() ?? "";
  const to = params.get("to")?.toLowerCase();
  return {
    from: SOURCE_EXTENSION.test(from) ? from : null,
    to: CONVERT_TARGETS.find((target) => target === to) ?? null,
  };
}
