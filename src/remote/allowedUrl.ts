export const MAX_REMOTE_BYTES = 100 * 1024 * 1024;

const BLOCKED_SUFFIXES = [".local", ".localhost", ".internal", ".localdomain", ".home.arpa"];
const PIRATE_LIBRARY_NAMES = new Set([
  "annas-archive",
  "libgen",
  "z-lib",
  "zlibrary",
  "z-library",
  "sci-hub",
  "1lib",
  "b-ok",
  "booksc",
  "singlelogin",
  "libgenesis",
  "welib",
  "3lib",
  "bookzz",
  "bookfi",
  "pdfdrive",
  "oceanofpdf",
]);
const PIRATE_LIBRARY_DOMAINS = ["library.lol"];

const pirateLabel = (label: string) =>
  PIRATE_LIBRARY_NAMES.has(label) || [...PIRATE_LIBRARY_NAMES].some((name) => label.startsWith(`${name}-`));

const pirateLibrary = (host: string) =>
  host.split(".").some(pirateLabel) ||
  PIRATE_LIBRARY_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));

export const parseHttpUrl = (raw: string): URL | null => {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
};

export function isSameAddress(one: string, other: string) {
  const address = parseHttpUrl(one)?.href;
  return address !== undefined && address === parseHttpUrl(other)?.href;
}

const privateIPv4 = (host: string) => {
  const parts = host.split(".").map(Number);
  const [a = 0, b = 0] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && parts[2] === 0) ||
    (a === 198 && (b === 18 || b === 19))
  );
};

const mappedIPv4 = (host: string) => {
  const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(host);
  if (dotted) return dotted[1]!;
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
  if (!hex) return null;
  const high = parseInt(hex[1]!, 16);
  const low = parseInt(hex[2]!, 16);
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
};

const privateIPv6 = (host: string) => {
  const mapped = mappedIPv4(host);
  if (mapped) return privateIPv4(mapped);
  return (
    host === "::" ||
    host === "::1" ||
    /^f[cd][0-9a-f]{2}:/.test(host) ||
    /^fe[89ab][0-9a-f]:/.test(host) ||
    /^ff[0-9a-f]{2}:/.test(host)
  );
};

export function allowedUrl(raw: string): URL | null {
  const url = parseHttpUrl(raw);
  if (!url || url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return null;
  if (host.startsWith("[")) return privateIPv6(host.slice(1, -1)) ? null : url;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return privateIPv4(host) ? null : url;
  if (!host.includes(".")) return null;
  if (BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return null;
  if (pirateLibrary(host)) return null;
  return url;
}
