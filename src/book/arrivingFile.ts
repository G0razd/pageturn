export interface ArrivingFile {
  size: number;
  whole: Promise<Blob>;
  onBytes(listener: (bytes: Uint8Array) => void): void;
  readPart(begin: number, end: number, signal: AbortSignal): Promise<Uint8Array | null>;
}
