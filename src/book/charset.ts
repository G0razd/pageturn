const BYTE_ORDER_MARKS = [
  { label: "utf-8", bytes: [0xef, 0xbb, 0xbf] },
  { label: "utf-16le", bytes: [0xff, 0xfe] },
  { label: "utf-16be", bytes: [0xfe, 0xff] },
];
const DECLARATION_BYTES = 8192;
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/g;
const XML_ENCODING = /^\W*<\?xml\s[^>]*?encoding\s*=\s*["']([^"']+)["']/i;
const META_CHARSET = /<meta\s[^>]*?charset\s*=\s*["']?\s*([^\s"';/>]+)/i;
const UNTRUSTED_DECLARATION = /^(?:utf-|windows-1252$)/;
const GOOD_PER_BROKEN_BYTE = 2;
const GOOD_PER_BROKEN_CHARACTER = 20;
const REPLACEMENT_CHARACTER = 0xfffd;

export function markedCharset(bytes: Uint8Array): string | null {
  const mark = BYTE_ORDER_MARKS.find((entry) => entry.bytes.every((byte, index) => bytes[index] === byte));
  return mark?.label ?? null;
}

function knownCharset(label: string): string | null {
  try {
    return new TextDecoder(label).encoding;
  } catch {
    return null;
  }
}

export function declaredCharset(bytes: Uint8Array): string | null {
  const head = new TextDecoder("latin1")
    .decode(bytes.subarray(0, DECLARATION_BYTES))
    .replace(HTML_COMMENT, "");
  const label = (XML_ENCODING.exec(head) ?? META_CHARSET.exec(head))?.[1];
  return label ? knownCharset(label) : null;
}

export function decodeDeclared(bytes: Uint8Array, charset: string): string | null {
  if (UNTRUSTED_DECLARATION.test(charset)) return null;
  const text = new TextDecoder(charset).decode(bytes);
  let good = 0;
  let broken = 0;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    if (code < 0x80) continue;
    if (code < 0xa0 || code === REPLACEMENT_CHARACTER) broken++;
    else good++;
  }
  if (broken * GOOD_PER_BROKEN_CHARACTER <= good) return text;
  return charset === "iso-8859-2" ? new TextDecoder("windows-1250").decode(bytes) : null;
}

function utf8SequenceLength(bytes: Uint8Array, at: number): number {
  const lead = bytes[at]!;
  if (lead < 0x80) return 1;
  if (lead < 0xc2 || lead > 0xf4) return 0;
  const length = lead < 0xe0 ? 2 : lead < 0xf0 ? 3 : 4;
  for (let next = at + 1; next < at + length; next++) if (((bytes[next] ?? 0) & 0xc0) !== 0x80) return 0;
  return length;
}

export function decodeDamagedUtf8(
  bytes: Uint8Array,
  strayCharset: (readable: string) => string,
): string | null {
  const broken: number[] = [];
  let good = 0;
  for (let at = 0; at < bytes.length;) {
    const length = utf8SequenceLength(bytes, at);
    if (!length) broken.push(at);
    if (length > 1) good++;
    at += length || 1;
  }
  if (broken.length * GOOD_PER_BROKEN_BYTE >= good) return null;
  const utf8 = new TextDecoder("utf-8");
  const readable = [-1, ...broken].map((at, index) => utf8.decode(bytes.subarray(at + 1, broken[index])));
  const stray = new TextDecoder(strayCharset(readable.join("")));
  return readable
    .map(
      (part, index) =>
        (index ? stray.decode(bytes.subarray(broken[index - 1]!, broken[index - 1]! + 1)) : "") + part,
    )
    .join("");
}
