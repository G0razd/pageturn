import { openBook } from "../book/open.ts";
import type { AskPassword, Book } from "../book/types.ts";
import type { ExportContext } from "../export/exportController.ts";
import { exportFormats, type ExportFormat } from "../export/formats.ts";
import { afterPrint } from "../export/print.ts";
import type { PrintSetup } from "../export/printOptions.ts";
import { runExport, type ExportResult } from "../export/runExport.ts";
import type { ConvertTarget } from "./route.ts";

function formatForTarget(book: Book, target: ConvertTarget): ExportFormat {
  if (target !== "pdf") return target;
  return exportFormats(book).includes("pdf-print") ? "pdf-print" : "pdf-original";
}

export async function convertFile(
  file: Blob,
  name: string,
  target: ConvertTarget,
  { signal, onProgress, askPassword }: ExportContext & { askPassword?: AskPassword },
  print?: PrintSetup,
): Promise<ExportResult> {
  const book = await openBook(file, name, askPassword);
  try {
    signal.throwIfAborted();
    const result = await runExport(book, formatForTarget(book, target), {
      originalFile: file,
      signal,
      onProgress,
      print,
    });
    if (result.kind === "printed") afterPrint(() => book.destroy());
    else book.destroy();
    return result;
  } catch (error) {
    book.destroy();
    throw error;
  }
}
