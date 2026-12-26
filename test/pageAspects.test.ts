// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { configureAssets } from "../src/book/assets.ts";
import { openDjvu } from "../src/book/djvu.ts";
import { openPdf } from "../src/book/pdf.ts";
import { readAspects } from "../src/reader/usePageAspects.ts";
import { pdfFile, prepareNodePdf } from "./pdfFile.ts";

const reading = async (shapes: (number | Error)[], cancelAfter = Infinity) => {
  const seen: number[][] = [];
  let asked = 0;
  await readAspects(
    {
      pageCount: shapes.length,
      pageAspect: async (index) => {
        asked++;
        const shape = shapes[index]!;
        if (shape instanceof Error) throw shape;
        return shape;
      },
    },
    () => asked >= cancelAfter,
    (aspects) => seen.push(aspects),
  );
  return { seen, asked };
};

describe("readAspects", () => {
  it("starts with the shape of page 1 and then gives every page its own", async () => {
    expect((await reading([0.7, 1.4, 0.7])).seen).toEqual([
      [0.7, 0.7, 0.7],
      [0.7, 1.4, 0.7],
    ]);
  });

  it("reports pages of one shape once", async () => {
    expect((await reading([0.7, 0.7, 0.7])).seen).toEqual([[0.7, 0.7, 0.7]]);
  });

  it("gives a page it cannot measure the shape of page 1", async () => {
    expect((await reading([0.7, new Error("broken"), 0, 1.4])).seen.at(-1)).toEqual([0.7, 0.7, 0.7, 1.4]);
  });

  it("stops when the view is gone", async () => {
    expect(await reading([0.7, 1.4, 0.7, 0.7], 2)).toEqual({ seen: [[0.7, 0.7, 0.7, 0.7]], asked: 2 });
  });
});

describe("the shape of a page", () => {
  beforeAll(prepareNodePdf);

  it("is that page's own in a PDF", async () => {
    const book = await openPdf(
      pdfFile(
        [["Report"], ["Table"]],
        [],
        [
          [600, 800],
          [800, 400],
        ],
      ),
      "report.pdf",
    );
    expect([await book.pageAspect(0), await book.pageAspect(1)]).toEqual([0.75, 2]);
    book.destroy();
  });

  it("follows the rotation of a DjVu page", async () => {
    const pages = [
      { width: 300, height: 400, rotation: 0 },
      { width: 400, height: 300, rotation: 90 },
      { width: 300, height: 400, rotation: 180 },
      { width: 600, height: 300, rotation: 270 },
    ];
    const task = (value: unknown) => ({ run: async () => value });
    vi.stubGlobal("DjVu", {
      Worker: class {
        createDocument = async () => {};
        terminate = () => {};
        run = (...tasks: { run(): Promise<number> }[]) => Promise.all(tasks.map((one) => one.run()));
        doc = {
          getPagesQuantity: () => task(pages.length),
          getContents: () => task(null),
          getPage: (number: number) => ({
            getWidth: () => task(pages[number - 1]!.width),
            getHeight: () => task(pages[number - 1]!.height),
            getRotation: () => task(pages[number - 1]!.rotation),
          }),
        };
      },
    });
    configureAssets({ djvuScript: "/djvu.js" });
    const append = vi.spyOn(document.head, "append").mockImplementation((script) => {
      queueMicrotask(() => (script as HTMLScriptElement).onload?.(new Event("load")));
    });
    const book = await openDjvu(new Blob(["x"]), "scan.djvu");
    append.mockRestore();
    expect(await Promise.all(pages.map((_, index) => book.pageAspect(index)))).toEqual([
      0.75, 0.75, 0.75, 0.5,
    ]);
    vi.unstubAllGlobals();
  });
});
