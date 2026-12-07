import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import type { Location, NavRequest, PdfBook } from "../book/types.ts";
import { FlipBook, type FlipBookHandle, type PageSource } from "./FlipBook.tsx";
import { LayoutProgress } from "./LayoutProgress.tsx";
import { pdfPageSize } from "./layout.ts";
import { pageAspect, renderPdfPage, type PdfRendering } from "./pdfRender.ts";
import { useElementSize } from "./useElementSize.ts";
import type { ViewHandle, ViewPosition } from "./view.ts";

const MARGIN = 24;

export function PdfBookView({
  book,
  initial,
  onPosition,
  ref,
}: {
  book: PdfBook;
  initial: Location;
  onPosition(position: ViewPosition): void;
  ref?: Ref<ViewHandle>;
}) {
  const area = useRef<HTMLDivElement>(null);
  const size = useElementSize(area);
  const flip = useRef<FlipBookHandle>(null);
  const location = useRef(initial);
  const [aspect, setAspect] = useState<number | null>(null);
  const compact = (size?.width ?? 1000) < 600;

  useEffect(() => {
    let cancelled = false;
    void pageAspect(book.pdf).then((value) => {
      if (!cancelled) setAspect(value);
    });
    return () => {
      cancelled = true;
    };
  }, [book]);

  const source = useMemo<PageSource | null>(() => {
    if (!size || !aspect) return null;
    const margin = compact ? 0 : MARGIN;
    const { pageWidth, pageHeight, spread } = pdfPageSize(
      size.width - margin * 2,
      size.height - margin * 2,
      aspect,
    );
    const renderings = new Map<number, PdfRendering>();
    return {
      count: book.pageCount,
      width: pageWidth,
      height: pageHeight,
      spread,
      startPage: Math.min(location.current.unit, book.pageCount - 1),
      isHard: (index) => index === 0,
      pageClass: (index) => (index === 0 ? "pt-pdf-page pt-cover-page" : "pt-pdf-page"),
      fill(index, element) {
        const canvas = document.createElement("canvas");
        canvas.className = "pt-pdf-canvas";
        element.replaceChildren(canvas);
        const rendering = renderPdfPage(book.pdf, index, canvas, pageWidth);
        renderings.set(index, rendering);
        return rendering.done;
      },
      clear(index) {
        renderings.get(index)?.cancel();
        renderings.delete(index);
      },
    };
  }, [book, size, aspect, compact]);

  const navigate = (request: NavRequest) => {
    const unit =
      request.kind === "location"
        ? request.location.unit
        : request.kind === "text"
          ? request.unit
          : request.target.unit;
    flip.current?.turnTo(unit);
  };

  useImperativeHandle(ref, () => ({
    navigate,
    next: () => flip.current?.next(),
    prev: () => flip.current?.prev(),
    seek: (fraction) => flip.current?.turnTo(Math.round(fraction * (book.pageCount - 1))),
  }));

  return (
    <div className={`pt-book-area${compact ? " compact" : ""}`} ref={area}>
      {!source && <LayoutProgress done={0} total={1} label="Opening PDF" />}
      {source && (
        <FlipBook
          ref={flip}
          source={source}
          onFlip={(index) => {
            location.current = { unit: index, progress: 0 };
            onPosition({
              location: location.current,
              page: index,
              pages: book.pageCount,
              fraction: book.pageCount > 1 ? index / (book.pageCount - 1) : 0,
            });
          }}
        />
      )}
    </div>
  );
}
