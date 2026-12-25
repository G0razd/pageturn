import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Location, NavRequest, PagedBook, TextSpan } from "../book/types.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { pdfScrollWidth } from "./layout.ts";
import { paintDecorations, textLayersOf, type Decorations } from "./decorations.ts";
import { createPageSheet } from "./pageSheet.ts";
import { renderBookPage, type PageRendering } from "./pageRender.ts";
import { scrollScreen, type Glide } from "./screenScroll.ts";
import "./textLayer.css";
import { textRange } from "./textRange.ts";
import { useElementSize } from "./useElementSize.ts";
import type { ViewHandle, ViewPosition } from "./view.ts";

const PAGE_GAP = 16;
const READING_LINE = 1 / 3;

export function PagedScrollView({
  book,
  columnWidth,
  light,
  initial,
  decorations,
  onPosition,
  ref,
}: {
  book: PagedBook;
  columnWidth: number;
  light: boolean;
  initial: Location;
  decorations: Decorations;
  onPosition(position: ViewPosition): void;
  ref?: Ref<ViewHandle>;
}) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const size = useElementSize(scroller);
  const [aspect, setAspect] = useState<number | null>(null);
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;
  const location = useRef(initial);
  const glide = useRef<Glide | null>(null);
  const sought = useRef<TextSpan | null>(null);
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

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve(book.pageAspect(0)).then((value) => {
      if (!cancelled) setAspect(value);
    });
    return () => {
      cancelled = true;
    };
  }, [book]);

  const width = size ? pdfScrollWidth(size.width - (size.width < 600 ? 16 : 48), columnWidth) : 0;
  const height = aspect ? width / aspect : 0;
  const stride = height + PAGE_GAP;

  const scrollToUnit = (unit: number, smooth: boolean) => {
    glide.current = null;
    scroller.current?.scrollTo({ top: unit * stride, behavior: smooth ? "smooth" : "auto" });
  };

  const dropSought = () => {
    sought.current = null;
  };

  const turnScreen = (direction: 1 | -1) => {
    dropSought();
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
      dropSought();
      scrollToUnit(Math.round(fraction * (book.pageCount - 1)), false);
    },
  }));

  useEffect(() => {
    const element = scroller.current;
    if (!element || !stride) return;
    element.scrollTop = location.current.unit * stride;
    const renderings = new Map<number, PageRendering>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const page = entry.target as HTMLElement;
          const index = Number(page.dataset.index);
          if (entry.isIntersecting && !renderings.has(index)) {
            const { sheet, canvas, textLayer } = createPageSheet(index);
            page.replaceChildren(sheet);
            const rendering = renderBookPage(book, index, canvas, width, light, textLayer);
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
        const unit = Math.min(
          book.pageCount - 1,
          Math.floor((element.scrollTop + element.clientHeight * READING_LINE) / stride),
        );
        location.current = { unit, progress: 0 };
        const max = element.scrollHeight - element.clientHeight;
        onPositionRef.current({
          location: location.current,
          page: unit,
          pages: book.pageCount,
          fraction: max > 0 ? element.scrollTop / max : 0,
        });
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
  }, [book, stride, width, light, paint, revealSought]);

  return (
    <div
      className="pt-scroll pt-pdf-scroll"
      ref={scroller}
      onWheel={dropSought}
      onPointerDown={dropSought}
      onKeyDown={dropSought}
    >
      {stride > 0 &&
        Array.from({ length: book.pageCount }, (_, index) => (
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
