import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import type { Location, NavRequest, PagedBook } from "../book/types.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { FlipBook, type FlipBookHandle } from "./FlipBook.tsx";
import type { PageSource } from "./bookEngine.ts";
import { LayoutProgress } from "./LayoutProgress.tsx";
import type { PageTurn } from "../perf/policy.ts";
import { isPhoneStage, pdfPageSize, stageInset, type GeometryOptions } from "./layout.ts";
import { paintDecorations, textLayersOf, type Decorations } from "./decorations.ts";
import { renderPageInBox } from "./pageInBox.ts";
import type { PageRendering } from "./pageRender.ts";
import { heldPage } from "./spreads.ts";
import "./textLayer.css";
import { useDebounced } from "./useDebounced.ts";
import { useHeldSwipe } from "./useHeldSwipe.ts";
import { firstPageAspect } from "./usePageAspects.ts";
import { useLayoutSize } from "./useLayoutSize.ts";
import type { ViewHandle, ViewPosition } from "./view.ts";

const LAYOUT_SETTLE_MS = 220;

export function PagedBookView({
  book,
  geometry,
  turn,
  light,
  focus,
  parallax,
  initial,
  decorations,
  onPosition,
  onPageError,
  ref,
}: {
  book: PagedBook;
  geometry: GeometryOptions;
  turn: PageTurn;
  light: boolean;
  focus: boolean;
  parallax: boolean;
  initial: Location;
  decorations: Decorations;
  onPosition(position: ViewPosition, byReader: boolean): void;
  onPageError?(failure: unknown): void;
  ref?: Ref<ViewHandle>;
}) {
  const t = useT();
  const area = useRef<HTMLDivElement>(null);
  const { layout: size, fit } = useLayoutSize(area);
  const flip = useRef<FlipBookHandle>(null);
  const location = useRef(initial);
  const [aspect, setAspect] = useState<number | null>(null);
  const lightRef = useRef(light);
  lightRef.current = light;
  const onPageErrorRef = useRef(onPageError);
  onPageErrorRef.current = onPageError;
  const decorationsRef = useRef(decorations);
  decorationsRef.current = decorations;
  const settledGeometry = useDebounced(geometry, LAYOUT_SETTLE_MS);
  const compact = size ? isPhoneStage(size.width, size.height) : false;

  const paint = useCallback(
    () => paintDecorations(decorationsRef.current, (unit) => textLayersOf(area.current, unit)),
    [],
  );

  useEffect(paint, [paint, decorations]);

  useEffect(() => {
    let cancelled = false;
    void firstPageAspect(book).then((value) => {
      if (!cancelled) setAspect(value);
    });
    return () => {
      cancelled = true;
    };
  }, [book]);

  const source = useMemo<PageSource | null>(() => {
    if (!size || !aspect) return null;
    const margin = stageInset(size.width, size.height);
    const { pageWidth, pageHeight, spread } = pdfPageSize(
      size.width - margin * 2,
      size.height - margin * 2,
      aspect,
      settledGeometry,
    );
    const renderings = new Map<number, PageRendering>();
    return {
      count: book.pageCount,
      width: pageWidth,
      height: pageHeight,
      spread,
      startPage: Math.min(location.current.unit, book.pageCount - 1),
      isHard: (index) => index === 0,
      pageClass: (index) => (index === 0 ? "pt-pdf-page pt-cover-page" : "pt-pdf-page"),
      fill(index, element) {
        const box = { width: pageWidth, height: pageHeight };
        const rendering = renderPageInBox(
          book,
          index,
          element,
          box,
          lightRef.current,
          onPageErrorRef.current,
        );
        renderings.set(index, rendering);
        return rendering.done.then(paint);
      },
      clear(index) {
        renderings.get(index)?.cancel();
        renderings.delete(index);
      },
    };
  }, [book, size, aspect, compact, settledGeometry, paint]);

  useHeldSwipe(area, source, (direction) => {
    if (direction === 1) flip.current?.next();
    else flip.current?.prev();
  });

  const navigate = (request: NavRequest) => {
    const unit =
      request.kind === "location"
        ? request.location.unit
        : request.kind === "text"
          ? request.unit
          : request.target.unit;
    location.current = { unit, progress: 0 };
    flip.current?.turnTo(unit);
  };

  useImperativeHandle(ref, () => ({
    navigate,
    next: () => flip.current?.next(),
    prev: () => flip.current?.prev(),
    seek: (fraction) => flip.current?.turnTo(Math.round(fraction * (book.pageCount - 1))),
  }));

  return (
    <div className={`pt-book-area${compact ? " compact" : ""}`} ref={area} style={fit}>
      {!source && (
        <LayoutProgress
          done={0}
          total={1}
          label={t("layout.openingFormat", { format: book.format === "djvu" ? "DjVu" : "PDF" })}
        />
      )}
      {source && (
        <FlipBook
          ref={flip}
          source={source}
          turn={turn}
          light={light}
          focus={focus}
          parallax={parallax}
          onFlip={(index, byReader) => {
            location.current = { unit: heldPage(location.current.unit, index, source.spread), progress: 0 };
            onPosition(
              {
                location: location.current,
                page: location.current.unit,
                pages: book.pageCount,
                fraction: book.pageCount > 1 ? index / (book.pageCount - 1) : 0,
              },
              byReader,
            );
          }}
        />
      )}
    </div>
  );
}
