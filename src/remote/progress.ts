import { formatDecimal, formatPercent, t } from "../i18n/translate.ts";

export const formatSize = (bytes: number) =>
  bytes > 1024 * 1024 ? `${formatDecimal(bytes / 1024 / 1024)} MB` : `${Math.round(bytes / 1024)} kB`;

export function describeProgress(loaded: number, total: number | null) {
  if (!total) return t("download.progress", { loaded: formatSize(loaded) });
  return t("download.progressOf", {
    loaded: formatSize(loaded),
    total: formatSize(total),
    percent: formatPercent(Math.min(1, loaded / total)),
  });
}
