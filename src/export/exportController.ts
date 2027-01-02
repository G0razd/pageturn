import { CopyRefused } from "./copyRefused.ts";
import type { ExportResult } from "./runExport.ts";

export type ExportState =
  | { status: "idle" }
  | { status: "running"; key: string; progress: { done: number; total: number } | null }
  | { status: "done"; key: string; result: ExportResult }
  | { status: "cancelled"; key: string }
  | { status: "copyReady"; key: string; text: string }
  | { status: "failed"; key: string; message: string };

export interface ExportContext {
  signal: AbortSignal;
  onProgress(done: number, total: number): void;
}

export type ExportJob = (context: ExportContext) => Promise<ExportResult>;

const IDLE: ExportState = { status: "idle" };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function createExportController() {
  let state: ExportState = IDLE;
  let abort: AbortController | null = null;
  let current = 0;
  const listeners = new Set<() => void>();

  const set = (next: ExportState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  const start = (key: string, job: ExportJob) => {
    if (state.status === "running") return;
    const controller = new AbortController();
    const id = ++current;
    abort = controller;
    set({ status: "running", key, progress: null });
    const onProgress = (done: number, total: number) => {
      if (id === current && state.status === "running")
        set({ status: "running", key, progress: { done, total } });
    };
    job({ signal: controller.signal, onProgress }).then(
      (result) => {
        if (id === current) set({ status: "done", key, result });
      },
      (error: unknown) => {
        if (id !== current) return;
        if (error instanceof CopyRefused) set({ status: "copyReady", key, text: error.text });
        else set({ status: "failed", key, message: messageOf(error) });
      },
    );
  };

  const cancel = () => {
    if (state.status !== "running") return;
    abort?.abort();
    current++;
    set({ status: "cancelled", key: state.key });
  };

  const reset = () => {
    if (state.status === "running") return;
    set(IDLE);
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return { getState: () => state, subscribe, start, cancel, reset };
}
