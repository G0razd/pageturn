import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import type { Location, NavRequest, ReflowBook } from "../book/types.ts";
import { highlightRanges, textRange } from "./textRange.ts";
import { internalLink, type Highlight, type ViewHandle, type ViewPosition } from "./view.ts";

const TOP_OFFSET = 72;

export function ReflowScrollView({
  book,
  initial,
  highlight,
  onPosition,
  ref,
}: {
  book: ReflowBook;
  initial: Location;
  highlight: Highlight | null;
  onPosition(position: ViewPosition): void;
  ref?: Ref<ViewHandle>;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLElement>(null);
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;

  const section = (unit: number) =>
    article.current?.querySelector<HTMLElement>(`section[data-unit="${unit}"]`);

  const scrollToTop = (top: number, smooth: boolean) =>
    scroller.current?.scrollTo({ top: Math.max(0, top - TOP_OFFSET), behavior: smooth ? "smooth" : "auto" });

  const revealSection = (element: HTMLElement) => {
    if (scroller.current) scroller.current.scrollTop = Math.max(0, element.offsetTop - TOP_OFFSET);
  };

  const offsetIn = (element: { getBoundingClientRect(): DOMRect }) =>
    element.getBoundingClientRect().top -
    scroller.current!.getBoundingClientRect().top +
    scroller.current!.scrollTop;

  const navigate = (request: NavRequest, smooth = true) => {
    if (request.kind === "location") {
      const element = section(request.location.unit);
      if (element) scrollToTop(element.offsetTop + element.offsetHeight * request.location.progress, smooth);
    } else if (request.kind === "text") {
      const element = section(request.unit);
      if (element) revealSection(element);
      const range = element ? textRange(element, request.start, request.end) : null;
      if (range) scrollToTop(offsetIn(range) - window.innerHeight * 0.25, smooth);
    } else {
      const sectionElement = section(request.target.unit);
      if (sectionElement) revealSection(sectionElement);
      const anchor = request.target.anchor
        ? article.current?.querySelector(`#${CSS.escape(request.target.anchor)}`)
        : null;
      const element = anchor ?? section(request.target.unit);
      if (element) scrollToTop(offsetIn(element), smooth);
    }
  };

  useImperativeHandle(ref, () => ({
    navigate: (request) => navigate(request),
    next: () => scroller.current?.scrollBy({ top: scroller.current.clientHeight * 0.85, behavior: "smooth" }),
    prev: () =>
      scroller.current?.scrollBy({ top: -scroller.current.clientHeight * 0.85, behavior: "smooth" }),
    seek: (fraction) => {
      const element = scroller.current;
      if (element) element.scrollTop = fraction * (element.scrollHeight - element.clientHeight);
    },
  }));

  useEffect(() => {
    navigate({ kind: "location", location: initial }, false);
  }, [book]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let frame = 0;
    const report = () => {
      frame = 0;
      const sections = Array.from(article.current?.children ?? []) as HTMLElement[];
      const line = element.scrollTop + TOP_OFFSET + 1;
      let current = sections[0];
      for (const candidate of sections) {
        if (candidate.offsetTop <= line) current = candidate;
        else break;
      }
      if (!current) return;
      const max = element.scrollHeight - element.clientHeight;
      onPositionRef.current({
        location: {
          unit: Number(current.dataset.unit),
          progress: Math.min(1, Math.max(0, (line - current.offsetTop) / Math.max(1, current.offsetHeight))),
        },
        fraction: max > 0 ? element.scrollTop / max : 0,
      });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(report);
    };
    element.addEventListener("scroll", onScroll, { passive: true });
    report();
    return () => {
      element.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [book]);

  useEffect(() => {
    if (!highlight) {
      highlightRanges([]);
      return;
    }
    const element = section(highlight.unit);
    const range = element ? textRange(element, highlight.start, highlight.end) : null;
    highlightRanges(range ? [range] : []);
  }, [highlight]);

  return (
    <div className="pt-scroll" ref={scroller}>
      <article
        className="book-content pt-scroll-article"
        lang={book.language}
        ref={article}
        onClick={(event) => {
          const link = internalLink(event.nativeEvent);
          if (link) navigate({ kind: "target", target: link });
        }}
      >
        {book.chapters.map((chapter, unit) => (
          <section
            key={unit}
            id={`c${unit}`}
            data-unit={unit}
            className={`pt-scroll-chapter${chapter.continued ? " continued" : ""}`}
            dangerouslySetInnerHTML={{ __html: chapter.html }}
          />
        ))}
      </article>
    </div>
  );
}
