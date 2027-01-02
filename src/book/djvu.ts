import { t } from "../i18n/translate.ts";
import { BookError, decoderUnavailable } from "./bookError.ts";
import { assetUrl } from "./assets.ts";
import {
  drawnSize,
  isSharpEnough,
  keptSize,
  pagesToDrop,
  releaseCanvas,
  shrinkToCanvas,
  type PixelSize,
} from "./pageRaster.ts";
import { rememberPageTexts } from "./pageTexts.ts";
import type { PagedBook, TocItem } from "./types.ts";

const PAGE_REFERENCE = /^#(\d+)$/;

let scriptLoaded: Promise<void> | null = null;

function loadDjvuScript(): Promise<void> {
  const url = assetUrl("djvuScript");
  if (!url)
    return Promise.reject(
      new BookError(t("error.djvuDecoder"), { cause: new Error("configureAssets has no djvuScript") }),
    );
  scriptLoaded ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoaded = null;
      script.remove();
      reject(decoderUnavailable(new Error(`${url} could not be loaded`)));
    };
    document.head.append(script);
  });
  return scriptLoaded;
}

function bookmarksToToc(bookmarks: DjVuBookmark[] | null): TocItem[] {
  return (bookmarks ?? []).map((bookmark) => {
    const page = PAGE_REFERENCE.exec(bookmark.url)?.[1];
    return {
      label: bookmark.description.trim() || "Untitled",
      target: page ? { unit: Number(page) - 1 } : null,
      children: bookmarksToToc(bookmark.children ?? null),
    };
  });
}

export async function openDjvu(file: Blob, fileName: string): Promise<PagedBook> {
  const buffer = await file.arrayBuffer();
  await loadDjvuScript();
  const worker = new DjVu.Worker();
  try {
    await worker.createDocument(buffer);
    const pageCount = await worker.doc.getPagesQuantity().run();
    const toc = bookmarksToToc(
      await worker.doc
        .getContents()
        .run()
        .catch(() => null),
    );
    const texts = rememberPageTexts((index) =>
      worker.doc
        .getPage(index + 1)
        .getText()
        .run(),
    );
    const aspects = new Map<number, Promise<number>>();
    const keptPages = new Map<number, { scan: PixelSize; canvas: HTMLCanvasElement }>();
    let queue: Promise<unknown> = Promise.resolve();

    const inTurn = (work: () => Promise<void>): Promise<void> => {
      const next = queue.then(work);
      queue = next.catch(() => undefined);
      return next;
    };

    const keptPage = async (index: number, width: number) => {
      const earlier = keptPages.get(index);
      if (earlier && isSharpEnough(earlier.canvas, earlier.scan, drawnSize(earlier.scan, width))) {
        keptPages.delete(index);
        keptPages.set(index, earlier);
        return earlier;
      }
      const image = await worker.doc
        .getPage(index + 1)
        .getImageData()
        .run();
      if (earlier) releaseCanvas(earlier.canvas);
      const scan = { width: image.width, height: image.height };
      const page = { scan, canvas: shrinkToCanvas(image, keptSize(scan, drawnSize(scan, width))) };
      keptPages.delete(index);
      keptPages.set(index, page);
      const sizes = Array.from(keptPages, ([key, { canvas }]): [number, PixelSize] => [key, canvas]);
      for (const dropped of pagesToDrop(sizes)) {
        releaseCanvas(keptPages.get(dropped)!.canvas);
        keptPages.delete(dropped);
      }
      return page;
    };

    return {
      kind: "paged",
      format: "djvu",
      pageCount,
      title: fileName.replace(/\.djvu?$/i, ""),
      author: "",
      toc,
      pageText: texts.get,
      pageAspect(index) {
        let aspect = aspects.get(index);
        if (!aspect) {
          const page = worker.doc.getPage(index + 1);
          aspect = worker
            .run(page.getWidth(), page.getHeight(), page.getRotation())
            .then(([width, height, rotation]) => (rotation % 180 ? height / width : width / height));
          aspects.set(index, aspect);
        }
        return aspect;
      },
      renderPage(index, canvas, cssWidth, pixelRatio, signal) {
        return inTurn(async () => {
          if (signal?.aborted) return;
          const width = cssWidth * pixelRatio;
          const page = await keptPage(index, width);
          if (signal?.aborted) return;
          const size = drawnSize(page.scan, width);
          canvas.width = size.width;
          canvas.height = size.height;
          const context = canvas.getContext("2d")!;
          context.imageSmoothingQuality = "high";
          context.drawImage(page.canvas, 0, 0, size.width, size.height);
        });
      },
      destroy() {
        worker.terminate();
        for (const { canvas } of keptPages.values()) releaseCanvas(canvas);
        keptPages.clear();
      },
    };
  } catch (error) {
    worker.terminate();
    throw error;
  }
}
