import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { pdfPixelRatio } from "../perf/policy.ts";

export interface PdfRendering {
  cancel(): void;
  done: Promise<void>;
}

export function renderPdfPage(
  pdf: PDFDocumentProxy,
  index: number,
  canvas: HTMLCanvasElement,
  cssWidth: number,
  light = false,
): PdfRendering {
  let task: RenderTask | null = null;
  let cancelled = false;
  const done = pdf.getPage(index + 1).then(async (page) => {
    if (cancelled) return;
    const ratio = pdfPixelRatio(window.devicePixelRatio, light);
    const viewport = page.getViewport({ scale: (cssWidth / page.getViewport({ scale: 1 }).width) * ratio });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    task = page.render({ canvasContext: canvas.getContext("2d")!, viewport });
    await task.promise.catch((error: unknown) => {
      if (!(error instanceof Error && error.name === "RenderingCancelledException")) throw error;
    });
  });
  return {
    done,
    cancel() {
      cancelled = true;
      task?.cancel();
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}

export async function pageAspect(pdf: PDFDocumentProxy): Promise<number> {
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  return viewport.width / viewport.height;
}
