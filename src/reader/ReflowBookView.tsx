import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { Location, NavRequest, ReflowBook } from "../book/types.ts";
import { FlipBook, type FlipBookHandle } from "./FlipBook.tsx";
import type { PageSource } from "./bookEngine.ts";
import type { PageTurn } from "../perf/policy.ts";
import {
  isPhoneStage,
  pageGeometry,
  phoneMargins,
  stageInset,
  trackLocation,
  type GeometryOptions,
} from "./layout.ts";
import { Paginator, reflowSource } from "./paginator.ts";
import { paintDecorations, type Decorations } from "./decorations.ts";
import { useDebounced } from "./useDebounced.ts";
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
  parallax: boolean;
  initial: Location;
  decorations: Decorations;
  onPosition(position: ViewPosition): void;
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
    const inset = stageInset(size.width, size.height);
    const width = size.width - inset * 2;
    const height = size.height - inset * 2;
    const geometry = pageGeometry(width, height, phoneMargins(geometryRef.current, width, height));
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

  const onFlip = (index: number) => {
    if (state.phase !== "ready") return;
    const { map } = state.paginator;
    if (index > 0 && index < map.total) location.current = trackLocation(map, location.current, index);
    onPosition({
      location: location.current,
      page: index,
      pages: state.source.count,
      fraction: state.source.count > 1 ? index / (state.source.count - 1) : 0,
      label: state.paginator.headAt(index, state.heads),
    });
  };

  const navigate = async (request: NavRequest) => {
    if (state.phase !== "ready") {
      pending.current = request;
      return;
    }
    const { paginator } = state;
    let index: number;
    if (request.kind === "location") index = paginator.map.indexOf(request.location);
    else if (request.kind === "text")
      index = await paginator.pageOfText(request.unit, request.start, request.end);
    else if (request.target.anchor)
      index = await paginator.pageOfAnchor(request.target.unit, request.target.anchor);
    else index = paginator.map.index(request.target.unit, 0);
    flip.current?.turnTo(index);
  };

  useEffect(() => {
    if (state.phase !== "ready" || !pending.current) return;
    const request = pending.current;
    pending.current = null;
    void navigate(request);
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
