const REMOVED_GUTENBERG_IDS = new Set([22555, 29592, 31617, 31757, 34225, 35327, 36459, 47754, 52894, 61851]);
const GUTENBERG_DOMAINS = ["gutenberg.org", "pglaf.org"];

const decodedPath = (url: URL) =>
  url.pathname.replace(/%([0-9a-f]{2})/gi, (_, code: string) => String.fromCharCode(parseInt(code, 16)));

export function isRemovedBook(url: URL) {
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!GUTENBERG_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`))) return false;
  return (decodedPath(url).match(/[0-9]+/g) ?? []).some((id) => REMOVED_GUTENBERG_IDS.has(Number(id)));
}
