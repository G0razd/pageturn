import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import type { Location, NavRequest, PagedBook, TextSpan } from "../book/types.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { pdfScrollWidth } from "./layout.ts";
import { paintDecorations, textLayersOf, type Decorations } from "./decorations.ts";
import { renderPageInBox } from "./pageInBox.ts";
import type { PageRendering } from "./pageRender.ts";
import { pageStrip, placeTop, stripPlace, type StripPlace } from "./pageStrip.ts";
import { GLIDE_MS, scrollScreen, type Glide } from "./screenScroll.ts";
import "./textLayer.css";
import { textRange } from "./textRange.ts";
import { useElementSize } from "./useElementSize.ts";
import { usePageAspects } from "./usePageAspects.ts";
import { useScrollMoves } from "./useScrollMoves.ts";
import type { ViewHandle, ViewPosition } from "./view.ts";

const PAGE_GAP = 16;
const READING_LINE = 1 / 3;
const JUMP_MS = 1000;

export function PagedScrollView({
  book,
  columnWidth,
  light,
  initial,
  decorations,
  onPosition,
  onPageError,
  ref,
}: {
  book: PagedBook;
  columnWidth: number;
  light: boolean;
  initial: Location;
  decorations: Decorations;
  onPosition(position: ViewPosition, byReader: boolean): void;
  onPageError?(failure: unknown): void;
  ref?: Ref<ViewHandle>;
}) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const size = useElementSize(scroller);
  const moves = useScrollMoves(scroller);
  const aspects = usePageAspects(book);
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;
  const lastPage = book.pageCount - 1;
  const place = useRef<StripPlace>({ page: Math.min(initial.unit, lastPage), share: 0 });
  const held = useRef<number | null>(place.current.page);
  const glide = useRef<Glide | null>(null);
  const sought = useRef<TextSpan | null>(null);
  const onPageErrorRef = useRef(onPageError);
  onPageErrorRef.current = onPageError;
  const decorationsRef = useRef(decorations);
  decorationsRef.current = decorations;

  const paint = useCallback(
    () => paintDecorations(decorationsRef.current, (unit) => textLayersOf(scroller.current, unit)),
    [],
  );

  useEffect(paint, [paint, decorations]);

  const revealSought = useCallback(() => {
    const element = scroller.current;
    if (!element || !sought.current) return;
    const { unit, start, end } = sought.current;
    for (const layer of textLayersOf(element, unit)) {
      const range = textRange(layer, start, end);
      if (!range) continue;
      sought.current = null;
      const top = range.getBoundingClientRect().top - element.getBoundingClientRect().top;
      element.scrollBy({ top: top - element.clientHeight * READING_LINE, behavior: "smooth" });
    }
  }, []);

  const width = size ? pdfScrollWidth(size.width - (size.width < 600 ? 16 : 48), columnWidth) : 0;
  const strip = useMemo(
    () => (aspects && width > 0 ? pageStrip(aspects, width, PAGE_GAP) : null),
    [aspects, width],
  );

  const scrollToUnit = (unit: number, smooth: boolean) => {
    const page = Math.min(unit, lastPage);
    glide.current = null;
    held.current = page;
    moves.readerMoves(JUMP_MS);
    if (strip) scroller.current?.scrollTo({ top: strip.tops[page], behavior: smooth ? "smooth" : "auto" });
  };

  const releasePlace = () => {
    sought.current = null;
    held.current = null;
  };

  const turnScreen = (direction: 1 | -1) => {
    releasePlace();
    moves.readerMoves(GLIDE_MS);
    if (scroller.current) glide.current = scrollScreen(scroller.current, direction, glide.current);
  };

  useImperativeHandle(ref, () => ({
    navigate: (request: NavRequest) => {
      sought.current = request.kind === "text" ? request : null;
      scrollToUnit(
        request.kind === "location"
          ? request.location.unit
          : request.kind === "text"
            ? request.unit
            : request.target.unit,
        true,
      );
      revealSought();
    },
    next: () => turnScreen(1),
    prev: () => turnScreen(-1),
    seek: (fraction) => {
      sought.current = null;
      scrollToUnit(Math.round(fraction * lastPage), false);
    },
  }));

  useEffect(() => {
    const element = scroller.current;
    if (!element || !strip) return;
    const asked = held.current !== null && held.current !== place.current.page ? held.current : null;
    if (asked !== null) place.current = { page: asked, share: 0 };
    element.scrollTop = placeTop(strip, place.current);
    if (asked === null) moves.layoutMoved(element.scrollTop);
    else moves.readerMoves(JUMP_MS);
    const renderings = new Map<number, PageRendering>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const page = entry.target as HTMLElement;
          const index = Number(page.dataset.index);
          if (entry.isIntersecting && !renderings.has(index)) {
            const box = { width, height: strip.heights[index]! };
            const rendering = renderPageInBox(book, index, page, box, light, onPageErrorRef.current);
            renderings.set(index, rendering);
            void rendering.done.then(() => {
              paint();
              revealSought();
            });
          } else if (!entry.isIntersecting && renderings.has(index)) {
            renderings.get(index)!.cancel();
            renderings.delete(index);
            page.replaceChildren();
          }
        }
      },
      { root: element, rootMargin: "1200px 0px" },
    );
    for (const page of Array.from(element.querySelectorAll(".pt-pdf-scroll-page"))) observer.observe(page);
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        place.current = stripPlace(strip, element.scrollTop, element.clientHeight, held.current);
        const unit = place.current.page;
        const max = element.scrollHeight - element.clientHeight;
        onPositionRef.current(
          {
            location: { unit, progress: 0 },
            page: unit,
            pages: book.pageCount,
            fraction: max > 0 ? element.scrollTop / max : 0,
          },
          moves.isReader(element.scrollTop, element),
        );
      });
    };
    element.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      for (const rendering of renderings.values()) rendering.cancel();
    };
  }, [book, strip, width, light, paint, revealSought, moves]);

  return (
    <div
      className="pt-scroll pt-pdf-scroll"
      ref={scroller}
      onWheel={releasePlace}
      onPointerDown={releasePlace}
      onKeyDown={releasePlace}
    >
      {strip &&
        strip.heights.map((height, index) => (
          <div
            key={index}
            className="pt-pdf-scroll-page"
            data-index={index}
            style={{ width, height, marginBottom: PAGE_GAP }}
            aria-label={t("reader.page", { page: index + 1 })}
          />
        ))}
    </div>
  );
}
