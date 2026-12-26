// @vitest-environment jsdom
import { expect, it } from "vitest";
import { configureAssets } from "../src/book/assets.ts";
import { openBook } from "../src/book/open.ts";
import { pdfFile, prepareNodePdf } from "./pdfFile.ts";

it("does not blame the file when the PDF worker cannot be loaded", async () => {
  await prepareNodePdf();
  configureAssets({ pdfWorker: "file:///gone/worker.mjs" });
  await expect(openBook(pdfFile([["The lantern burned."]]), "tales.pdf")).rejects.toThrow(
    /^Setting up fake worker failed/,
  );
});
