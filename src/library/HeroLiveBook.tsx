import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type Ref } from "react";
import { openBook } from "../book/open.ts";
import { runningHeads } from "../book/runningHeads.ts";
import type { Location, ReflowBook } from "../book/types.ts";
import { FlipBook, type FlipBookHandle } from "../reader/FlipBook.tsx";
import type { PageSource } from "../reader/bookEngine.ts";
import { bookCaseColor } from "../reader/caseColor.ts";
import { Paginator, reflowSource } from "../reader/paginator.ts";
import { shownSettings } from "../reader/layoutMode.ts";
import { DEFAULT_SETTINGS, typographyStyle } from "../reader/settings.ts";
import { useElementSize } from "../reader/useElementSize.ts";
import { heroFrame, heroGeometry, heroLocation, heroScale, SAMPLE } from "./hero.ts";

export interface HeroLiveBookHandle {
  next(): void;
  prev(): void;
}

const HERO_TYPOGRAPHY = typographyStyle(
  shownSettings({ ...DEFAULT_SETTINGS, layout: "fit" }),
) as CSSProperties;

interface Ready {
  source: PageSource;
  paginator: Paginator;
}

export function HeroLiveBook({
  file,
  onReady,
  onFailed,
  onLocation,
  ref,
}: {
  file: Blob;
  onReady(): void;
  onFailed(): void;
  onLocation(location: Location): void;
  ref?: Ref<HeroLiveBookHandle>;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const size = useElementSize(stage);
  const flip = useRef<FlipBookHandle>(null);
  const location = useRef<Location>({ unit: 0, progress: 0 });
  const onReadyRef = useRef(onReady);
  const onLocationRef = useRef(onLocation);
  const onFailedRef = useRef(onFailed);
  onReadyRef.current = onReady;
  onFailedRef.current = onFailed;
  onLocationRef.current = onLocation;
  const [book, setBook] = useState<ReflowBook | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const [closed, setClosed] = useState(true);
  const [fontEpoch, setFontEpoch] = useState(0);
  const spread = size ? size.width > size.height : null;

  useImperativeHandle(
    ref,
    () => ({ next: () => flip.current?.next(), prev: () => flip.current?.prev() }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    let opened: { destroy(): void } | null = null;
    openBook(file, SAMPLE.name).then(
      (result) => {
        opened = result;
        if (cancelled) return result.destroy();
        if (result.kind === "reflow") setBook(result);
        else onFailedRef.current();
      },
      () => {
        if (!cancelled) onFailedRef.current();
      },
    );
    return () => {
      cancelled = true;
      opened?.destroy();
    };
  }, [file]);

  useEffect(() => {
    const host = stage.current;
    if (!book || spread === null || !host) return;
    let cancelled = false;
    const paginator = new Paginator(book, heroGeometry(spread), host);
    void (async () => {
      const fonts = await paginator.loadFonts();
      void fonts.late.then((arrived) => {
        if (arrived && !cancelled) setFontEpoch((epoch) => epoch + 1);
      });
      const finished = await paginator.paginate(
        () => cancelled,
        () => undefined,
      );
      const caseColor = await bookCaseColor(book);
      if (!finished || cancelled) return;
      const at = location.current;
      const source = reflowSource({
        book,
        paginator,
        startPage: at.unit === 0 && at.progress === 0 ? 0 : paginator.map.indexOf(at),
        chapterTitles: runningHeads(book),
        caseColor,
      });
      setReady({ source, paginator });
    })();
    return () => {
      cancelled = true;
      paginator.destroy();
    };
  }, [book, spread, fontEpoch]);

  useEffect(() => {
    if (ready) onReadyRef.current();
  }, [ready]);

  const onFlip = (index: number) => {
    if (!ready) return;
    setClosed(index === 0);
    location.current = heroLocation(index, ready.paginator.map);
    onLocationRef.current(location.current);
  };

  const frame = ready ? heroFrame(ready.paginator.geometry) : null;
  const scale = frame && size ? heroScale(size, frame) : 0;

  return (
    <div
      className={`pt-hero-live${closed ? " closed" : ""}${ready?.source.spread ? " spread" : ""}`}
      ref={stage}
      style={HERO_TYPOGRAPHY}
    >
      {book && <style>{book.css}</style>}
      {ready && (
        <div className="pt-hero-live-float">
          <div
            className="pt-hero-live-scale"
            style={{
              width: frame?.width,
              height: frame?.height,
              transform: `translate(-50%, -50%) scale(${scale})`,
            }}
          >
            <FlipBook ref={flip} source={ready.source} turn="auto" light={false} onFlip={onFlip} />
          </div>
        </div>
      )}
    </div>
  );
}
