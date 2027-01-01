import { t } from "../i18n/translate.ts";
import { BookError, decoderUnavailable } from "./bookError.ts";
import { assetUrl } from "./assets.ts";
import { rememberPageTexts } from "./pageTexts.ts";
import type { PagedBook, TocItem } from "./types.ts";

const DECODED_PAGES_KEPT = 6;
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
    const decoded = new Map<number, ImageData>();
    let queue: Promise<unknown> = Promise.resolve();

    const decode = (index: number, signal?: AbortSignal): Promise<ImageData | null> => {
      const next = queue.then(async () => {
        if (signal?.aborted) return null;
        const cached = decoded.get(index);
        if (cached) {
          decoded.delete(index);
          decoded.set(index, cached);
          return cached;
        }
        const image = await worker.doc
          .getPage(index + 1)
          .getImageData()
          .run();
        decoded.set(index, image);
        if (decoded.size > DECODED_PAGES_KEPT) decoded.delete(decoded.keys().next().value!);
        return image;
      });
      queue = next.catch(() => undefined);
      return next;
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
      async renderPage(index, canvas, cssWidth, pixelRatio, signal) {
        const image = await decode(index, signal);
        if (!image || signal?.aborted) return;
        const source = document.createElement("canvas");
        source.width = image.width;
        source.height = image.height;
        source.getContext("2d")!.putImageData(image, 0, 0);
        canvas.width = Math.round(cssWidth * pixelRatio);
        canvas.height = Math.round((canvas.width * image.height) / image.width);
        const context = canvas.getContext("2d")!;
        context.imageSmoothingQuality = "high";
        context.drawImage(source, 0, 0, canvas.width, canvas.height);
      },
      destroy() {
        worker.terminate();
      },
    };
  } catch (error) {
    worker.terminate();
    throw error;
  }
}
