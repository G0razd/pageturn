import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Location, NavRequest, PagedBook } from "../book/types.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { pdfScrollWidth } from "./layout.ts";
import { createPageSheet } from "./pageSheet.ts";
import { renderBookPage, type PageRendering } from "./pageRender.ts";
import { scrollScreen, type Glide } from "./screenScroll.ts";
import "./textLayer.css";
import { useElementSize } from "./useElementSize.ts";
import type { ViewHandle, ViewPosition } from "./view.ts";

const PAGE_GAP = 16;

export function PagedScrollView({
  book,
  columnWidth,
  light,
  initial,
  onPosition,
  ref,
}: {
  book: PagedBook;
  columnWidth: number;
  light: boolean;
  initial: Location;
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

  const turnScreen = (direction: 1 | -1) => {
    if (scroller.current) glide.current = scrollScreen(scroller.current, direction, glide.current);
  };

  useImperativeHandle(ref, () => ({
    navigate: (request: NavRequest) =>
      scrollToUnit(
        request.kind === "location"
          ? request.location.unit
          : request.kind === "text"
            ? request.unit
            : request.target.unit,
        true,
      ),
    next: () => turnScreen(1),
    prev: () => turnScreen(-1),
    seek: (fraction) => scrollToUnit(Math.round(fraction * (book.pageCount - 1)), false),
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
            const { sheet, canvas, textLayer } = createPageSheet();
            page.replaceChildren(sheet);
            renderings.set(index, renderBookPage(book, index, canvas, width, light, textLayer));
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
          Math.floor((element.scrollTop + element.clientHeight / 3) / stride),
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
  }, [book, stride, width, light]);

  return (
    <div className="pt-scroll pt-pdf-scroll" ref={scroller}>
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
