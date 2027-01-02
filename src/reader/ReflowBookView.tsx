import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Location, NavRequest, ReflowBook } from "../book/types.ts";
import { FlipBook, type FlipBookHandle } from "./FlipBook.tsx";
import type { PageSource } from "./bookEngine.ts";
import type { PageTurn } from "../perf/policy.ts";
import { isPhoneStage, stagePage, trackLocation, type GeometryOptions } from "./layout.ts";
import { Paginator, reflowSource } from "./paginator.ts";
import { paintDecorations, type Decorations } from "./decorations.ts";
import { heldPage } from "./spreads.ts";
import { useDebounced } from "./useDebounced.ts";
import { useHeldSwipe } from "./useHeldSwipe.ts";
import { useLayoutSize } from "./useLayoutSize.ts";
import { internalLink, type ViewHandle, type ViewPosition } from "./view.ts";
import { bookCaseColor } from "./caseColor.ts";
import { LayoutProgress } from "./LayoutProgress.tsx";
import { runningHeads } from "../book/runningHeads.ts";

const LAYOUT_SETTLE_MS = 220;

type Phase =
  | { phase: "layout"; done: number }
  | { phase: "ready"; source: PageSource; paginator: Paginator; heads: string[] };

export function ReflowBookView({
  book,
  typography,
  geometry: geometryOptions,
  turn,
  light,
  focus,
  parallax,
  initial,
  decorations,
  onPosition,
  ref,
}: {
  book: ReflowBook;
  typography: string;
  geometry: GeometryOptions;
  turn: PageTurn;
  light: boolean;
  focus: boolean;
  parallax: boolean;
  initial: Location;
  decorations: Decorations;
  onPosition(position: ViewPosition, byReader: boolean): void;
  ref?: Ref<ViewHandle>;
}) {
  const area = useRef<HTMLDivElement>(null);
  const { layout: size, fit } = useLayoutSize(area);
  const flip = useRef<FlipBookHandle>(null);
  const location = useRef(initial);
  const pending = useRef<NavRequest | null>(null);
  const decorationsRef = useRef(decorations);
  decorationsRef.current = decorations;
  const [state, setState] = useState<Phase>({ phase: "layout", done: 0 });
  const geometryRef = useRef(geometryOptions);
  geometryRef.current = geometryOptions;
  const lightRef = useRef(light);
  lightRef.current = light;
  const [fontEpoch, setFontEpoch] = useState(0);
  const settledTypography = useDebounced(typography, LAYOUT_SETTLE_MS);

  const paint = useCallback(() => {
    paintDecorations(
      decorationsRef.current,
      (unit) => area.current?.querySelectorAll(`.flip-page .pt-columns[data-unit="${unit}"]`) ?? [],
    );
  }, []);

  const compact = size ? isPhoneStage(size.width, size.height) : false;

  useEffect(() => {
    const host = area.current;
    if (!size || !host) return;
    let cancelled = false;
    let paintFrame = 0;
    const paintSoon = () => {
      cancelAnimationFrame(paintFrame);
      paintFrame = requestAnimationFrame(paint);
    };
    const geometry = stagePage(size.width, size.height, geometryRef.current);
    const paginator = new Paginator(book, geometry, host, lightRef.current);
    setState({ phase: "layout", done: 0 });
    void (async () => {
      const fonts = await paginator.loadFonts();
      void fonts.late.then((arrived) => {
        if (arrived && !cancelled) setFontEpoch((epoch) => epoch + 1);
      });
      const finished = await paginator.paginate(
        () => cancelled,
        (done) => setState({ phase: "layout", done }),
      );
      const caseColor = await bookCaseColor(book);
      if (!finished || cancelled) return;
      const chapterTitles = runningHeads(book);
      const source = reflowSource({
        book,
        paginator,
        startPage: atStart(location.current) ? 0 : paginator.map.indexOf(location.current),
        chapterTitles,
        caseColor,
        onFill: paintSoon,
      });
      setState({ phase: "ready", source, paginator, heads: chapterTitles });
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(paintFrame);
      paginator.destroy();
    };
  }, [book, size, settledTypography, compact, fontEpoch]);

  const onFlip = (index: number, byReader: boolean) => {
    if (state.phase !== "ready") return;
    const { map } = state.paginator;
    const { spread } = state.source;
    if (index > 0 && index < map.total)
      location.current = trackLocation(map, location.current, index, spread);
    const page = heldPage(map.indexOf(location.current), index, spread);
    onPosition(
      {
        location: location.current,
        page,
        pages: state.source.count,
        fraction: state.source.count > 1 ? index / (state.source.count - 1) : 0,
        label: state.paginator.headAt(page, state.heads),
      },
      byReader,
    );
  };

  const navigate = async (request: NavRequest) => {
    if (state.phase !== "ready") {
      pending.current = request;
      return;
    }
    const { paginator } = state;
    const { map } = paginator;
    let place: Location;
    if (request.kind === "location") place = request.location;
    else if (request.kind === "text")
      place = map.locationIn(
        request.unit,
        await paginator.pageOfText(request.unit, request.start, request.end),
      );
    else {
      const { unit, anchor } = request.target;
      place = map.locationIn(unit, anchor ? await paginator.pageOfAnchor(unit, anchor) : map.index(unit, 0));
    }
    location.current = place;
    flip.current?.turnTo(map.indexOf(place));
  };

  useEffect(() => {
    if (state.phase !== "ready" || !pending.current) return;
    const request = pending.current;
    pending.current = null;
    void navigate(request);
  });

  useHeldSwipe(area, state.phase === "ready" ? state.source : null, (direction) => {
    if (direction === 1) flip.current?.next();
    else flip.current?.prev();
  });

  useEffect(paint, [paint, decorations, state]);

  useImperativeHandle(ref, () => ({
    navigate: (request) => void navigate(request),
    next: () => flip.current?.next(),
    prev: () => flip.current?.prev(),
    seek: (fraction) => {
      if (state.phase === "ready") flip.current?.turnTo(Math.round(fraction * (state.source.count - 1)));
    },
  }));

  return (
    <div className={`pt-book-area${compact ? " compact" : ""}`} ref={area} style={fit}>
      {state.phase === "layout" && <LayoutProgress done={state.done} total={book.chapters.length} />}
      {state.phase === "ready" && (
        <FlipBook
          ref={flip}
          source={state.source}
          turn={turn}
          light={light}
          focus={focus}
          parallax={parallax}
          onFlip={onFlip}
          onPageClick={(event) => {
            const link = internalLink(event);
            if (link) void navigate({ kind: "target", target: link });
          }}
        />
      )}
    </div>
  );
}

const atStart = (location: Location) => location.unit === 0 && location.progress === 0;
