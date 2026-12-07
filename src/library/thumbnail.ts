import type { Book } from "../book/types.ts";
import { renderPdfPage } from "../reader/pdfRender.ts";

const WIDTH = 240;

async function imageThumbnail(url: string): Promise<string | undefined> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = Math.round((WIDTH * image.naturalHeight) / Math.max(1, image.naturalWidth));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export async function thumbnail(book: Book): Promise<string | undefined> {
  try {
    if (book.kind === "reflow") return book.coverUrl ? await imageThumbnail(book.coverUrl) : undefined;
    const canvas = document.createElement("canvas");
    await renderPdfPage(book.pdf, 0, canvas, WIDTH / 1.5).done;
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return undefined;
  }
}
