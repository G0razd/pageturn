import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { SendRoute } from "../handover/route.ts";

export interface Incoming {
  id: number;
  name: string;
  size: number;
}

const READ_BYTES = 8 * 1024 * 1024;
const SAVE_BYTES = 768 * 1024;

export const openOutside = (url: string) => invoke<void>("open_outside", { url });

export const startReceiving = () => invoke<SendRoute>("start_receiving");

export const stopReceiving = () => invoke<void>("stop_receiving");

export const takeIncoming = () => invoke<Incoming[]>("take_incoming");

const partAddress = (id: number, from: number, length: number) =>
  `https://incoming.localhost/${id}/${from}/${length}`;

export async function readIncoming({ id, name, size }: Incoming): Promise<File> {
  try {
    const parts: Blob[] = [];
    for (let from = 0; from < size; from += READ_BYTES) {
      const response = await fetch(partAddress(id, from, Math.min(READ_BYTES, size - from)));
      if (!response.ok) throw new Error(`${name} could not be read`);
      parts.push(await response.blob());
    }
    const file = new File(parts, name);
    if (file.size !== size) throw new Error(`${name} changed while it was read`);
    return file;
  } finally {
    void invoke("drop_incoming", { id });
  }
}

export const onNative = (event: string, handler: (payload: unknown) => void) => {
  const stop = listen(event, ({ payload }) => handler(payload));
  return () => void stop.then((unlisten) => unlisten());
};

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const toBase64 = async (blob: Blob) => (await toDataUrl(blob)).split(",", 2)[1] ?? "";

export const readAsDataUrl = async (address: string) => toDataUrl(await (await fetch(address)).blob());

export async function saveFile(blob: Blob, name: string) {
  const id = await invoke<number | null>("begin_save", { name });
  if (id === null) return false;
  try {
    for (let from = 0; from < blob.size; from += SAVE_BYTES)
      await invoke("save_part", { id, part: await toBase64(blob.slice(from, from + SAVE_BYTES)) });
  } catch (error) {
    await invoke("finish_save", { id }).catch(() => undefined);
    throw error instanceof Error ? error : new Error(String(error));
  }
  await invoke("finish_save", { id });
  return true;
}
