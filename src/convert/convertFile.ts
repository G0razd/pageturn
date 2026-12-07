import { openBook } from "../book/open.ts";
import type { Book } from "../book/types.ts";
import type { ExportContext } from "../export/exportController.ts";
import { exportFormats, type ExportFormat } from "../export/formats.ts";
import { PRINT_ROOT_CLASS } from "../export/print.ts";
import { runExport, type ExportResult } from "../export/runExport.ts";
import type { ConvertTarget } from "./route.ts";

function formatForTarget(book: Book, target: ConvertTarget): ExportFormat {
  if (target !== "pdf") return target;
  return exportFormats(book).includes("pdf-print") ? "pdf-print" : "pdf-original";
}

function destroyAfterPrint(book: Book) {
  if (!document.querySelector(`.${PRINT_ROOT_CLASS}`)) return book.destroy();
  window.addEventListener("afterprint", () => book.destroy(), { once: true });
}

export async function convertFile(
  file: Blob,
  name: string,
  target: ConvertTarget,
  { signal, onProgress }: ExportContext,
): Promise<ExportResult> {
  const book = await openBook(file, name);
  try {
    signal.throwIfAborted();
    const result = await runExport(book, formatForTarget(book, target), {
      originalFile: file,
      signal,
      onProgress,
    });
    if (result.kind === "printed") destroyAfterPrint(book);
    else book.destroy();
    return result;
  } catch (error) {
    book.destroy();
    throw error;
  }
}
