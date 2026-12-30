const HASH_SEED = 0x811c9dc5;
const HASH_PRIME = 0x01000193;

export const plainEntryId = (name: string, size: number) =>
  `${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}-${size.toString(36)}`;

function hashOf(text: string) {
  let hash = HASH_SEED;
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, HASH_PRIME) >>> 0;
  return hash.toString(36);
}

export function entryId(name: string, size: number) {
  const plain = plainEntryId(name, size);
  const letters = name.normalize("NFC").toLowerCase();
  return /[^\p{ASCII}\P{L}]|[^\p{ASCII}\P{N}]/u.test(letters) ? `${hashOf(letters)}-${plain}` : plain;
}
