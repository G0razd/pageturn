import { useEffect, useState } from "react";
import { openBook } from "../book/open.ts";
import { reflowExportBook, type ExportBook } from "../export/model.ts";

const PAGED_FORMATS = new Set(["pdf", "djvu"]);

export function usePreviewBook(file: File | null, format: string | null | undefined, enabled: boolean) {
  const [preview, setPreview] = useState<{ file: File; book: ExportBook } | null>(null);
  const wanted = enabled && !!file && !!format && !PAGED_FORMATS.has(format);

  useEffect(() => {
    if (!wanted || !file) return;
    let cancelled = false;
    let destroy: (() => void) | null = null;
    openBook(file, file.name).then(
      (book) => {
        if (cancelled || book.kind !== "reflow") return book.destroy();
        destroy = () => book.destroy();
        setPreview({ file, book: reflowExportBook(book) });
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
      destroy?.();
      setPreview(null);
    };
  }, [file, wanted]);

  return preview && preview.file === file ? preview.book : null;
}
