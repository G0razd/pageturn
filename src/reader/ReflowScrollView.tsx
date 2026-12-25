import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import type { Location, NavRequest, ReflowBook } from "../book/types.ts";
import { paintDecorations, type Decorations } from "./decorations.ts";
import { holdPlace, progressInSection, topInSection } from "./holdPlace.ts";
import { scrollScreen, type Glide } from "./screenScroll.ts";
import { textRange } from "./textRange.ts";
import { internalLink, type ViewHandle, type ViewPosition } from "./view.ts";

const TOP_OFFSET = 72;

export function ReflowScrollView({
  book,
  initial,
  decorations,
  onPosition,
  ref,
}: {
  book: ReflowBook;
  initial: Location;
  decorations: Decorations;
  onPosition(position: ViewPosition): void;
  ref?: Ref<ViewHandle>;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLElement>(null);
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;
  const releasePlace = useRef(() => {});
  const glide = useRef<Glide | null>(null);

  const section = (unit: number) =>
    article.current?.querySelector<HTMLElement>(`section[data-unit="${unit}"]`);

  const offsetIn = (element: { getBoundingClientRect(): DOMRect }) =>
    element.getBoundingClientRect().top -
    scroller.current!.getBoundingClientRect().top +
    scroller.current!.scrollTop;

  const hold = (element: HTMLElement, top: () => number) => {
    releasePlace.current();
    if (scroller.current) releasePlace.current = holdPlace(scroller.current, element, top);
  };

  const navigate = (request: NavRequest) => {
    glide.current = null;
    if (request.kind === "location") {
      const { unit, progress } = request.location;
      const element = section(unit);
      if (element) hold(element, () => topInSection(element, progress) - TOP_OFFSET);
    } else if (request.kind === "text") {
      const element = section(request.unit);
      if (!element) return;
      const range = textRange(element, request.start, request.end);
      const above = () => (range ? scroller.current!.clientHeight * 0.25 : 0);
      hold(element, () => offsetIn(range ?? element) - TOP_OFFSET - above());
    } else {
      const { unit, anchor } = request.target;
      const element = section(unit);
      const target = anchor ? article.current?.querySelector(`#${CSS.escape(anchor)}`) : null;
      if (element) hold(element, () => offsetIn(target ?? element) - TOP_OFFSET);
    }
  };

  const turnScreen = (direction: 1 | -1) => {
    releasePlace.current();
    if (scroller.current) glide.current = scrollScreen(scroller.current, direction, glide.current);
  };

  useImperativeHandle(ref, () => ({
    navigate,
    next: () => turnScreen(1),
    prev: () => turnScreen(-1),
    seek: (fraction) => {
      releasePlace.current();
      glide.current = null;
      const element = scroller.current;
      if (element) element.scrollTop = fraction * (element.scrollHeight - element.clientHeight);
    },
  }));

  useEffect(() => {
    navigate({ kind: "location", location: initial });
    return () => releasePlace.current();
  }, [book]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let frame = 0;
    const report = () => {
      frame = 0;
      const sections = Array.from(article.current?.children ?? []) as HTMLElement[];
      const top = element.scrollTop + TOP_OFFSET;
      let current = sections[0];
      for (const candidate of sections) {
        if (candidate.offsetTop <= top + 1) current = candidate;
        else break;
      }
      if (!current) return;
      const max = element.scrollHeight - element.clientHeight;
      onPositionRef.current({
        location: {
          unit: Number(current.dataset.unit),
          progress: progressInSection(current, top),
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

  useEffect(
    () =>
      paintDecorations(decorations, (unit) => {
        const element = section(unit);
        return element ? [element] : [];
      }),
    [decorations],
  );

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
