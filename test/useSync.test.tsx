// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { SyncParts } from "../src/sync/useSync.ts";

vi.mock("idb-keyval", async () => (await import("./memoryIdb.ts")).memoryIdb);

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const entriesChanged = () => {};

let root: Root;
let parts: SyncParts | null = null;

async function renderSync(url: string | undefined, enabled: boolean) {
  vi.resetModules();
  vi.stubEnv("VITE_SYNC_URL", url);
  await import("../src/sync/parts.ts");
  const { useSync } = await import("../src/sync/useSync.ts");
  function Probe() {
    parts = useSync(enabled, entriesChanged).parts;
    return null;
  }
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe />));
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllEnvs();
});

it.each([
  ["without an address of the service", undefined, true],
  ["inside another page", "https://sync.example", false],
])("does nothing %s", async (_, url, enabled) => {
  await renderSync(url, enabled);
  for (let tries = 0; tries < 5; tries++) await settle();
  expect(parts).toBeNull();
});

it("offers signing in when the service has an address", async () => {
  await renderSync("https://sync.example", true);
  for (let tries = 0; tries < 100 && parts?.client.snapshot().stage !== "out"; tries++) await settle();
  expect(parts?.client.snapshot().stage).toBe("out");
});
