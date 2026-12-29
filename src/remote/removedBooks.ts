const REMOVED_GUTENBERG_IDS = new Set([22555, 29592, 31617, 31757, 34225, 35327, 36459, 47754, 52894, 61851]);
const GUTENBERG_DOMAINS = ["gutenberg.org", "pglaf.org"];

const decodedPath = (url: URL) => {
  try {
    return decodeURIComponent(url.pathname);
  } catch {
    return url.pathname;
  }
};

export function isRemovedBook(url: URL) {
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!GUTENBERG_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))) return false;
  return (decodedPath(url).match(/[0-9]+/g) ?? []).some((id) => REMOVED_GUTENBERG_IDS.has(Number(id)));
}
