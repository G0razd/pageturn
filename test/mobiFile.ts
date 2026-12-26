const HEADER_AT = 96;

const asFile = (bytes: Uint8Array): File =>
  ({
    name: "lantern.mobi",
    size: bytes.length,
    slice: (from?: number, to?: number) => asFile(bytes.slice(from, to)),
    arrayBuffer: async () => bytes.slice().buffer,
  }) as unknown as File;

export function mobiFile(encryption: number): File {
  const text = new TextEncoder().encode("<html><body><p>The lantern burned.</p></body></html>");
  const textAt = HEADER_AT + 256;
  const bytes = new Uint8Array(textAt + text.length);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, value: string) => bytes.set(new TextEncoder().encode(value), at);
  ascii(0, "Lantern");
  ascii(60, "BOOKMOBI");
  view.setUint16(76, 2);
  view.setUint32(78, HEADER_AT);
  view.setUint32(86, textAt);
  view.setUint16(HEADER_AT, 1);
  view.setUint16(HEADER_AT + 8, 1);
  view.setUint16(HEADER_AT + 10, 4096);
  view.setUint16(HEADER_AT + 12, encryption);
  ascii(HEADER_AT + 16, "MOBI");
  view.setUint32(HEADER_AT + 20, 232);
  view.setUint32(HEADER_AT + 28, 65001);
  view.setUint32(HEADER_AT + 36, 6);
  view.setUint32(HEADER_AT + 108, 2);
  view.setUint32(HEADER_AT + 244, 0xffffffff);
  bytes.set(text, textAt);
  return asFile(bytes);
}
