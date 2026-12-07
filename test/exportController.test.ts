import { describe, expect, it } from "vitest";
import { createExportController, type ExportJob } from "../src/export/exportController.ts";
import type { ExportResult } from "../src/export/runExport.ts";

const saved: ExportResult = { kind: "downloaded", fileName: "Dune.epub", bytes: 12 };

function deferred() {
  let resolve!: (result: ExportResult) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<ExportResult>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("createExportController", () => {
  it("starts idle", () => {
    expect(createExportController().getState()).toEqual({ status: "idle" });
  });

  it("goes from running to done with the result", async () => {
    const controller = createExportController();
    const pending = deferred();
    controller.start("epub", () => pending.promise);
    expect(controller.getState()).toEqual({ status: "running", key: "epub", progress: null });
    pending.resolve(saved);
    await settle();
    expect(controller.getState()).toEqual({ status: "done", key: "epub", result: saved });
  });

  it("reports progress while running", () => {
    const controller = createExportController();
    const job: ExportJob = ({ onProgress }) => {
      onProgress(3, 10);
      return deferred().promise;
    };
    controller.start("txt", job);
    expect(controller.getState()).toEqual({
      status: "running",
      key: "txt",
      progress: { done: 3, total: 10 },
    });
  });

  it("fails with the error message", async () => {
    const controller = createExportController();
    controller.start("md", () => Promise.reject(new Error("disk full")));
    await settle();
    expect(controller.getState()).toEqual({ status: "failed", key: "md", message: "disk full" });
  });

  it("ignores a second start while running", () => {
    const controller = createExportController();
    let started = 0;
    const job: ExportJob = () => {
      started++;
      return deferred().promise;
    };
    controller.start("txt", job);
    controller.start("html", job);
    expect(started).toBe(1);
    expect(controller.getState()).toMatchObject({ key: "txt" });
  });

  it("aborts the signal on cancel and ignores the late result", async () => {
    const controller = createExportController();
    const pending = deferred();
    let signal!: AbortSignal;
    controller.start("pdf-print", (context) => {
      signal = context.signal;
      return pending.promise;
    });
    controller.cancel();
    expect(signal.aborted).toBe(true);
    expect(controller.getState()).toEqual({ status: "cancelled", key: "pdf-print" });
    pending.resolve(saved);
    await settle();
    expect(controller.getState()).toEqual({ status: "cancelled", key: "pdf-print" });
  });

  it("ignores a late failure after cancel", async () => {
    const controller = createExportController();
    const pending = deferred();
    controller.start("epub", () => pending.promise);
    controller.cancel();
    pending.reject(new Error("aborted"));
    await settle();
    expect(controller.getState()).toEqual({ status: "cancelled", key: "epub" });
  });

  it("ignores progress after cancel", () => {
    const controller = createExportController();
    let report!: (done: number, total: number) => void;
    controller.start("epub", ({ onProgress }) => {
      report = onProgress;
      return deferred().promise;
    });
    controller.cancel();
    report(1, 2);
    expect(controller.getState().status).toBe("cancelled");
  });

  it("ignores progress from a cancelled run once a new run started", () => {
    const controller = createExportController();
    let report!: (done: number, total: number) => void;
    controller.start("epub", ({ onProgress }) => {
      report = onProgress;
      return deferred().promise;
    });
    controller.cancel();
    controller.start("txt", () => deferred().promise);
    report(5, 9);
    expect(controller.getState()).toEqual({ status: "running", key: "txt", progress: null });
  });

  it("can start again after cancel and after a failure", async () => {
    const controller = createExportController();
    controller.start("txt", () => deferred().promise);
    controller.cancel();
    controller.start("md", () => Promise.reject(new Error("nope")));
    await settle();
    controller.start("epub", () => Promise.resolve(saved));
    await settle();
    expect(controller.getState()).toEqual({ status: "done", key: "epub", result: saved });
  });

  it("does nothing on cancel or reset while idle or running respectively", () => {
    const controller = createExportController();
    controller.cancel();
    expect(controller.getState().status).toBe("idle");
    controller.start("txt", () => deferred().promise);
    controller.reset();
    expect(controller.getState().status).toBe("running");
  });

  it("returns to idle on reset after a result", async () => {
    const controller = createExportController();
    controller.start("txt", () => Promise.resolve(saved));
    await settle();
    controller.reset();
    expect(controller.getState()).toEqual({ status: "idle" });
  });

  it("notifies subscribers until they unsubscribe", async () => {
    const controller = createExportController();
    let calls = 0;
    const unsubscribe = controller.subscribe(() => calls++);
    controller.start("txt", () => Promise.resolve(saved));
    await settle();
    expect(calls).toBe(2);
    unsubscribe();
    controller.reset();
    expect(calls).toBe(2);
  });
});
