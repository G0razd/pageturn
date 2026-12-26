import { t } from "../i18n/translate.ts";
import { BookError } from "./bookError.ts";
import { textBook } from "./txt.ts";
import type { ReflowBook } from "./types.ts";

const CFB_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const END_OF_CHAIN = 0xfffffffe;
const FREE_SECTOR = 0xffffffff;
const DIRECTORY_ENTRY = 128;
const HEADER_DIFAT = 109;
const WORD_MAGIC = 0xa5ec;
const WORD_97 = 101;
const FIB_FLAGS = 0x0a;
const FLAG_ENCRYPTED = 0x0100;
const FLAG_TABLE_ONE = 0x0200;
const FIB_CCP_TEXT = 0x4c;
const FIB_FC_CLX = 0x1a2;
const FIB_LCB_CLX = 0x1a6;
const PIECE_DESCRIPTOR = 8;
const COMPRESSED = 0x40000000;
const SUMMARY_TITLE = 2;
const SUMMARY_AUTHOR = 4;
const SUMMARY_CODEPAGE = 1;
const VT_I2 = 2;
const VT_LPSTR = 30;
const VT_LPWSTR = 31;
const MAX_CHAIN = 1 << 22;

interface Entry {
  name: string;
  type: number;
  start: number;
  size: number;
}

export class CompoundFile {
  private readonly view: DataView;
  private readonly sectorSize: number;
  private readonly miniSectorSize: number;
  private readonly miniCutoff: number;
  private readonly fat: number[] = [];
  private readonly miniFat: number[];
  private readonly entries: Entry[];
  private readonly miniStream: Uint8Array;

  private readonly bytes: Uint8Array;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    if (!CFB_MAGIC.every((byte, index) => bytes[index] === byte)) throw new Error("Not a compound file");
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.sectorSize = 1 << this.view.getUint16(0x1e, true);
    this.miniSectorSize = 1 << this.view.getUint16(0x20, true);
    this.miniCutoff = this.view.getUint32(0x38, true);
    const fatSectors: number[] = [];
    for (let index = 0; index < HEADER_DIFAT; index++) {
      const sector = this.view.getUint32(0x4c + index * 4, true);
      if (sector < END_OF_CHAIN) fatSectors.push(sector);
    }
    let difat = this.view.getUint32(0x44, true);
    for (let guard = 0; difat < END_OF_CHAIN && guard < MAX_CHAIN; guard++) {
      const perSector = this.sectorSize / 4 - 1;
      for (let index = 0; index < perSector; index++) {
        const sector = this.u32(this.offsetOf(difat) + index * 4);
        if (sector < END_OF_CHAIN) fatSectors.push(sector);
      }
      difat = this.u32(this.offsetOf(difat) + perSector * 4);
    }
    for (const sector of fatSectors) {
      for (let index = 0; index < this.sectorSize / 4; index++)
        this.fat.push(this.u32(this.offsetOf(sector) + index * 4));
    }
    const miniFatBytes = this.chain(this.view.getUint32(0x3c, true));
    const miniView = new DataView(miniFatBytes.buffer, miniFatBytes.byteOffset, miniFatBytes.byteLength);
    this.miniFat = Array.from({ length: miniFatBytes.length / 4 }, (_, index) =>
      miniView.getUint32(index * 4, true),
    );
    this.entries = this.readDirectory(this.chain(this.view.getUint32(0x30, true)));
    const root = this.entries.find((entry) => entry.type === 5);
    this.miniStream = root ? this.chain(root.start).subarray(0, root.size) : new Uint8Array();
  }

  private u32(offset: number) {
    return offset + 4 <= this.bytes.length ? this.view.getUint32(offset, true) : END_OF_CHAIN;
  }

  private offsetOf(sector: number) {
    return (sector + 1) * this.sectorSize;
  }

  private chain(start: number): Uint8Array {
    const parts: Uint8Array[] = [];
    for (
      let sector = start, guard = 0;
      sector < END_OF_CHAIN && sector !== FREE_SECTOR && guard < MAX_CHAIN;
      guard++
    ) {
      const offset = this.offsetOf(sector);
      if (offset >= this.bytes.length) break;
      parts.push(this.bytes.subarray(offset, offset + this.sectorSize));
      sector = this.fat[sector] ?? END_OF_CHAIN;
    }
    return concat(parts);
  }

  private miniChain(start: number): Uint8Array {
    const parts: Uint8Array[] = [];
    for (let sector = start, guard = 0; sector < END_OF_CHAIN && guard < MAX_CHAIN; guard++) {
      const offset = sector * this.miniSectorSize;
      if (offset >= this.miniStream.length) break;
      parts.push(this.miniStream.subarray(offset, offset + this.miniSectorSize));
      sector = this.miniFat[sector] ?? END_OF_CHAIN;
    }
    return concat(parts);
  }

  private readDirectory(bytes: Uint8Array): Entry[] {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const entries: Entry[] = [];
    for (let offset = 0; offset + DIRECTORY_ENTRY <= bytes.length; offset += DIRECTORY_ENTRY) {
      const nameLength = Math.min(64, view.getUint16(offset + 0x40, true));
      const name = new TextDecoder("utf-16le").decode(
        bytes.subarray(offset, offset + Math.max(0, nameLength - 2)),
      );
      entries.push({
        name,
        type: view.getUint8(offset + 0x42),
        start: view.getUint32(offset + 0x74, true),
        size: view.getUint32(offset + 0x78, true),
      });
    }
    return entries;
  }

  has(name: string) {
    return this.entries.some((entry) => entry.type === 2 && entry.name === name);
  }

  stream(name: string): Uint8Array | null {
    const entry = this.entries.find((candidate) => candidate.type === 2 && candidate.name === name);
    if (!entry) return null;
    const data = entry.size < this.miniCutoff ? this.miniChain(entry.start) : this.chain(entry.start);
    return data.subarray(0, entry.size);
  }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function pieceTable(table: Uint8Array, offset: number, length: number) {
  const view = viewOf(table);
  let position = offset;
  const end = Math.min(table.length, offset + length);
  while (position < end && table[position] === 1) position += 3 + view.getUint16(position + 1, true);
  if (table[position] !== 2) throw new Error("No piece table");
  const size = view.getUint32(position + 1, true);
  const start = position + 5;
  const count = (size - 4) / (4 + PIECE_DESCRIPTOR);
  if (!Number.isInteger(count) || count < 1 || start + size > table.length)
    throw new Error("Bad piece table");
  return Array.from({ length: count }, (_, index) => ({
    from: view.getUint32(start + index * 4, true),
    to: view.getUint32(start + (index + 1) * 4, true),
    fc: view.getUint32(start + (count + 1) * 4 + index * PIECE_DESCRIPTOR + 2, true),
  }));
}

const cp1252 = new TextDecoder("windows-1252");
const utf16 = new TextDecoder("utf-16le");

function rawText(word: Uint8Array, table: Uint8Array, characters: number): string {
  const view = viewOf(word);
  const pieces = pieceTable(table, view.getUint32(FIB_FC_CLX, true), view.getUint32(FIB_LCB_CLX, true));
  let text = "";
  for (const piece of pieces) {
    if (piece.from >= characters) break;
    const count = Math.min(piece.to, characters) - piece.from;
    if (count <= 0) continue;
    if (piece.fc & COMPRESSED) {
      const start = (piece.fc & ~COMPRESSED) / 2;
      text += cp1252.decode(word.subarray(start, start + count));
    } else text += utf16.decode(word.subarray(piece.fc, piece.fc + count * 2));
  }
  return text;
}

export function cleanWordText(raw: string): string {
  let out = "";
  const fields: boolean[] = [];
  for (const char of raw) {
    const code = char.charCodeAt(0);
    if (code === 0x13) fields.push(false);
    else if (code === 0x14) {
      if (fields.length) fields[fields.length - 1] = true;
    } else if (code === 0x15) fields.pop();
    else if (fields.includes(false)) continue;
    else if (code === 0x0d || code === 0x07 || code === 0x0c) out += "\n\n";
    else if (code === 0x0b) out += "\n";
    else if (code === 0x09) out += " ";
    else if (code === 0x1e) out += "-";
    else if (code < 0x20 || code === 0x1f) continue;
    else out += char;
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

function summary(file: CompoundFile) {
  const stream = file.stream("\u0005SummaryInformation");
  const result = { title: "", author: "" };
  if (!stream || stream.length < 48) return result;
  const view = viewOf(stream);
  const section = view.getUint32(44, true);
  if (section + 8 > stream.length) return result;
  const count = view.getUint32(section + 4, true);
  const properties = new Map<number, number>();
  for (let index = 0; index < count && section + 16 + index * 8 <= stream.length; index++) {
    properties.set(
      view.getUint32(section + 8 + index * 8, true),
      section + view.getUint32(section + 12 + index * 8, true),
    );
  }
  const codepageAt = properties.get(SUMMARY_CODEPAGE);
  const codepage =
    codepageAt !== undefined && view.getUint32(codepageAt, true) === VT_I2
      ? view.getUint16(codepageAt + 4, true)
      : 1252;
  const read = (id: number) => {
    const at = properties.get(id);
    if (at === undefined || at + 8 > stream.length) return "";
    const type = view.getUint32(at, true);
    const length = view.getUint32(at + 4, true);
    if (type === VT_LPWSTR)
      return utf16
        .decode(stream.subarray(at + 8, at + 8 + length * 2))
        .split("\0")[0]!
        .trim();
    if (type !== VT_LPSTR) return "";
    const bytes = stream.subarray(at + 8, at + 8 + length);
    const label = codepage === 65001 ? "utf-8" : `windows-${codepage}`;
    try {
      return new TextDecoder(label).decode(bytes).split("\0")[0]!.trim();
    } catch {
      return cp1252.decode(bytes).split("\0")[0]!.trim();
    }
  };
  result.title = read(SUMMARY_TITLE);
  result.author = read(SUMMARY_AUTHOR);
  return result;
}

export function readWordDocument(bytes: Uint8Array, name: string) {
  const file = new CompoundFile(bytes);
  if (file.has("EncryptedPackage")) throw new BookError(t("word.encrypted"));
  const word = file.stream("WordDocument");
  if (!word || word.length < FIB_LCB_CLX + 4) throw new BookError(t("error.unsupported", { name }));
  const view = viewOf(word);
  if (view.getUint16(0, true) !== WORD_MAGIC) throw new BookError(t("word.oldDoc"));
  if (view.getUint16(2, true) < WORD_97) throw new BookError(t("word.oldDoc"));
  const flags = view.getUint16(FIB_FLAGS, true);
  if (flags & FLAG_ENCRYPTED) throw new BookError(t("word.encrypted"));
  const table = file.stream(flags & FLAG_TABLE_ONE ? "1Table" : "0Table");
  if (!table) throw new BookError(t("word.oldDoc"));
  const text = cleanWordText(rawText(word, table, view.getUint32(FIB_CCP_TEXT, true)));
  return { text, ...summary(file) };
}

export async function openDoc(file: Blob, name: string): Promise<ReflowBook> {
  const { text, title, author } = readWordDocument(new Uint8Array(await file.arrayBuffer()), name);
  if (!text) throw new BookError(t("word.empty"));
  const book = textBook(text, title || name.replace(/\.[^.]+$/, "") || "Untitled", "doc");
  return { ...book, author, notice: t("word.docNotice") };
}
