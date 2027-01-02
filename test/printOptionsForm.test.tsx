// @vitest-environment jsdom
import { zipSync } from "fflate";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Converter } from "../src/convert/Converter.tsx";
import { ExportPanel } from "../src/export/ExportPanel.tsx";
import { isPicturesOnly } from "../src/export/printOptions.ts";
import { prepareBlobs } from "./blobs.ts";

const ALL_OPTIONS = ["Paper size", "Margins", "Running header", "Page numbers", "Table of contents"];
const PICTURE = new Uint8Array([0xff, 0xd8, 0xff]);

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  prepareBlobs();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  URL.createObjectURL = () => "blob:page";
  URL.revokeObjectURL = () => undefined;
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

const optionLabels = () =>
  ALL_OPTIONS.filter((label) => host.querySelector(".pt-print-options")?.textContent?.includes(label));

async function pick(name: string, content: Uint8Array | string) {
  await act(async () => root.render(<Converter route={{ from: null, to: "pdf" }} />));
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [new File([content as BlobPart], name)] });
  await act(async () => input.dispatchEvent(new Event("change", { bubbles: true })));
  await vi.waitFor(async () => {
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
    expect(host.querySelector(".pt-print-preview")).not.toBeNull();
  });
}

it("offers only the paper size for a comic", async () => {
  await pick("hero.cbz", zipSync({ "001.jpg": PICTURE }));
  expect(optionLabels()).toEqual(["Paper size"]);
});

it("offers only the paper size for a comic in a plain archive", async () => {
  await pick("hero.zip", zipSync({ "info.txt": PICTURE, "001.jpg": PICTURE, "002.jpg": PICTURE }));
  expect(optionLabels()).toEqual(["Paper size"]);
});

it("offers every option for a book of text", async () => {
  await pick("kniha.txt", "Byl jednou jeden král.");
  expect(optionLabels()).toEqual(ALL_OPTIONS);
});

it("offers the same in the export panel of the reader", () => {
  const show = (format: string) =>
    act(() =>
      root.render(
        <ExportPanel
          formats={["pdf-print"]}
          pagesOnly={isPicturesOnly(format)}
          state={{ status: "idle" }}
          onRun={() => undefined}
          onCancel={() => undefined}
          onCopy={() => undefined}
        />,
      ),
    );
  show("cbz");
  expect(optionLabels()).toEqual(["Paper size"]);
  show("djvu");
  expect(optionLabels()).toEqual(["Paper size"]);
  show("epub");
  expect(optionLabels()).toEqual(ALL_OPTIONS);
});
