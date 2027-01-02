import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import type { Location, NavRequest, ReflowBook } from "../book/types.ts";
import { paintDecorations, type Decorations } from "./decorations.ts";
import { HOLD_MS, holdPlace, progressInSection, topInSection } from "./holdPlace.ts";
import { placeAtLine } from "./readingPlace.ts";
import { GLIDE_MS, scrollScreen, type Glide } from "./screenScroll.ts";
import { textRange } from "./textRange.ts";
import { useScrollMoves } from "./useScrollMoves.ts";
import { useWidePictures } from "./useWidePictures.ts";
import { internalLink, type ViewHandle, type ViewPosition } from "./view.ts";

const TOP_OFFSET = 72;
const PLACE_SETTLE_MS = 120;
const SEEK_MS = 200;

export function ReflowScrollView({
  book,
  typography,
  initial,
  decorations,
  onPosition,
  ref,
}: {
  book: ReflowBook;
  typography: string;
  initial: Location;
  decorations: Decorations;
  onPosition(position: ViewPosition, byReader: boolean): void;
  ref?: Ref<ViewHandle>;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const article = useRef<HTMLElement>(null);
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;
  const moves = useScrollMoves(scroller, article);
  const arrangePictures = useWidePictures(article, book);
  const at = useRef<{ location: Location; asked: boolean }>({ location: initial, asked: true });
  const releasePlace = useRef(() => {});
  const glide = useRef<Glide | null>(null);
  const held = useRef(false);
  const place = useRef<{ element: HTMLElement; top: () => number } | null>(null);

  const section = (unit: number) =>
    article.current?.querySelector<HTMLElement>(`section[data-unit="${unit}"]`);

  const sectionAt = (top: number) => {
    const sections = Array.from(article.current?.children ?? []) as HTMLElement[];
    let current = sections[0];
    for (const candidate of sections) {
      if (candidate.offsetTop <= top + 1) current = candidate;
      else break;
    }
    return current;
  };

  const offsetIn = (element: { getBoundingClientRect(): DOMRect }) =>
    element.getBoundingClientRect().top -
    scroller.current!.getBoundingClientRect().top -
    scroller.current!.clientTop +
    scroller.current!.scrollTop;

  const rememberPlace = () => {
    const box = scroller.current;
    if (!box || !article.current || held.current) return;
    const line = box.getBoundingClientRect().top + box.clientTop + TOP_OFFSET;
    const found = placeAtLine(article.current, line);
    if (!found) {
      const element = sectionAt(box.scrollTop + TOP_OFFSET);
      if (!element) return;
      const progress = progressInSection(element, box.scrollTop + TOP_OFFSET);
      place.current = { element, top: () => topInSection(element, progress) - TOP_OFFSET };
      return;
    }
    const { section: element, element: target, fraction } = found;
    place.current = {
      element,
      top: () => offsetIn(target) + target.getBoundingClientRect().height * fraction - TOP_OFFSET,
    };
  };

  const letGo = () => {
    releasePlace.current();
    held.current = false;
  };

  const hold = (element: HTMLElement, top: () => number) => {
    letGo();
    if (!scroller.current) return;
    place.current = { element, top };
    held.current = true;
    releasePlace.current = holdPlace(scroller.current, element, top, () => {
      held.current = false;
      rememberPlace();
    });
  };

  const restorePlace = () => {
    glide.current = null;
    if (!place.current || !scroller.current) return;
    hold(place.current.element, place.current.top);
    moves.layoutMoved(scroller.current.scrollTop);
  };

  const jump = (request: NavRequest) => {
    moves.readerMoves(HOLD_MS);
    navigate(request);
  };

  const navigate = (request: NavRequest) => {
    glide.current = null;
    at.current.asked = false;
    if (request.kind === "location") {
      const { unit, progress } = request.location;
      const element = section(unit);
      if (!element) return;
      at.current = { location: request.location, asked: true };
      hold(element, () => topInSection(element, progress) - TOP_OFFSET);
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
    letGo();
    moves.readerMoves(GLIDE_MS);
    if (scroller.current) glide.current = scrollScreen(scroller.current, direction, glide.current);
  };

  useImperativeHandle(ref, () => ({
    navigate: jump,
    next: () => turnScreen(1),
    prev: () => turnScreen(-1),
    seek: (fraction) => {
      letGo();
      moves.readerMoves(SEEK_MS);
      glide.current = null;
      const element = scroller.current;
      if (element) element.scrollTop = fraction * (element.scrollHeight - element.clientHeight);
    },
  }));

  useEffect(() => {
    navigate({ kind: "location", location: initial });
    moves.layoutMoved(scroller.current?.scrollTop ?? 0);
    return () => {
      letGo();
      place.current = null;
    };
  }, [book]);

  useLayoutEffect(arrangePictures, [book, typography]);

  useLayoutEffect(restorePlace, [typography]);

  useEffect(() => {
    if (!article.current) return;
    let width: number | null = null;
    const observer = new ResizeObserver(([entry]) => {
      const next = entry!.contentRect.width;
      if (width !== null && width !== next) {
        arrangePictures();
        restorePlace();
      }
      width = next;
    });
    observer.observe(article.current);
    return () => observer.disconnect();
  }, [book]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let frame = 0;
    let settle: ReturnType<typeof setTimeout> | undefined;
    let lastByReader = false;
    const report = (byReader: boolean) => {
      lastByReader = byReader;
      const top = element.scrollTop + TOP_OFFSET;
      const current = sectionAt(top);
      if (!current) return;
      const max = element.scrollHeight - element.clientHeight;
      const isAsked = held.current && at.current.asked;
      if ((byReader && !isAsked) || !section(at.current.location.unit))
        at.current = {
          location: { unit: Number(current.dataset.unit), progress: progressInSection(current, top) },
          asked: false,
        };
      onPositionRef.current(
        { location: at.current.location, fraction: max > 0 ? element.scrollTop / max : 0 },
        byReader,
      );
    };
    const onScroll = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          report(moves.isReader(element.scrollTop, element));
        });
      clearTimeout(settle);
      settle = setTimeout(() => {
        rememberPlace();
        if (lastByReader) report(true);
      }, PLACE_SETTLE_MS);
    };
    element.addEventListener("scroll", onScroll, { passive: true });
    report(moves.isReader(element.scrollTop, element));
    return () => {
      element.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      clearTimeout(settle);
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
    <div className="pt-scroll pt-text-scroll" ref={scroller}>
      <article
        className="book-content pt-scroll-article"
        lang={book.language}
        ref={article}
        onClick={(event) => {
          const link = internalLink(event.nativeEvent);
          if (link) jump({ kind: "target", target: link });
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
