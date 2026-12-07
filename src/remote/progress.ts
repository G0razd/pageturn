export const formatSize = (bytes: number) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} kB`;

export function describeProgress(loaded: number, total: number | null) {
  if (!total) return `Downloading… ${formatSize(loaded)}`;
  return `Downloading… ${formatSize(loaded)} of ${formatSize(total)} (${Math.min(100, Math.round((loaded / total) * 100))}%)`;
}
