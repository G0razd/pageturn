import { useEffect, useRef, useState, type ComponentType, type PointerEvent, type Ref } from "react";
import type { Location } from "../book/types.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { deviceSignals } from "../perf/device.ts";
import { Icon } from "../ui/Icon.tsx";
import { turnedPlace } from "./startPlace.ts";
import { heroGoesLive, SAMPLE } from "./hero.ts";
import type { HeroLiveBookHandle } from "./HeroLiveBook.tsx";

const SAMPLE_COVER = "/samples/alice-in-wonderland-cover.jpg";

const MAX_TILT = 14;

export interface SampleOpen {
  file: Blob;
  at?: Location;
}

interface LiveProps {
  file: Blob;
  onReady(): void;
  onFailed(): void;
  onLocation(location: Location): void;
  ref?: Ref<HeroLiveBookHandle>;
}

interface Live {
  Book: ComponentType<LiveProps>;
  file: Blob;
}

function tilt(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  const box = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - 0.5;
  const y = (event.clientY - box.top) / box.height - 0.5;
  event.currentTarget.style.setProperty("--tilt-x", `${(x * MAX_TILT * 2).toFixed(1)}deg`);
  event.currentTarget.style.setProperty("--tilt-y", `${(-y * MAX_TILT).toFixed(1)}deg`);
}

function untilt(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--tilt-x");
  event.currentTarget.style.removeProperty("--tilt-y");
}

async function loadLive(): Promise<Live> {
  const [module, file] = await Promise.all([
    import("./HeroLiveBook.tsx"),
    fetch(SAMPLE.url).then((response) => {
      if (!response.ok) throw new Error(String(response.status));
      return response.blob();
    }),
  ]);
  return { Book: module.HeroLiveBook, file };
}

export function HeroBook({ onOpen }: { onOpen(sample?: SampleOpen): void }) {
  const t = useT();
  const [goesLive, setGoesLive] = useState(() => heroGoesLive(deviceSignals()));
  const [wanted, setWanted] = useState(false);
  const [turnWhenReady, setTurnWhenReady] = useState(false);
  const [live, setLive] = useState<Live | null>(null);
  const [ready, setReady] = useState(false);
  const book = useRef<HeroLiveBookHandle>(null);
  const location = useRef<Location>({ unit: 0, progress: 0 });

  useEffect(() => {
    if (!goesLive || !wanted) return;
    let cancelled = false;
    loadLive().then(
      (loaded) => {
        if (!cancelled) setLive(loaded);
      },
      () => {
        if (cancelled) return;
        setWanted(false);
        setTurnWhenReady(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [goesLive, wanted]);

  useEffect(() => {
    if (!ready || !turnWhenReady) return;
    setTurnWhenReady(false);
    book.current?.next();
  }, [ready, turnWhenReady]);

  const turnNext = () => {
    if (ready) {
      book.current?.next();
      return;
    }
    setWanted(true);
    setTurnWhenReady(true);
  };

  const open = () => onOpen(live ? { file: live.file, at: turnedPlace(location.current) } : undefined);
  const LiveBook = live?.Book;

  return (
    <div className={`pt-hero-art${ready ? " live" : ""}`}>
      <div className="pt-hero-stage" role="group" aria-label={t("home.sample")}>
        <div
          className="pt-hero-book"
          onClick={ready ? undefined : open}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setWanted(true);
          }}
          onPointerMove={tilt}
          onPointerLeave={untilt}
          aria-hidden="true"
        >
          <span className="pt-hero-book-float">
            <span className="pt-hero-book-body">
              <span className="pt-hero-book-back" />
              <span className="pt-hero-book-spine" />
              <span className="pt-hero-book-pages" />
              <span className="pt-hero-book-cover">
                <img src={SAMPLE_COVER} alt="" width={280} height={400} />
              </span>
            </span>
          </span>
          <span className="pt-hero-book-shadow" />
        </div>
        {goesLive && live && LiveBook && (
          <LiveBook
            ref={book}
            file={live.file}
            onReady={() => setReady(true)}
            onFailed={() => {
              setReady(false);
              setGoesLive(false);
            }}
            onLocation={(next) => {
              location.current = next;
            }}
          />
        )}
      </div>
      <div className="pt-hero-controls">
        {goesLive && (
          <button
            className="pt-hero-turn"
            onClick={() => book.current?.prev()}
            aria-label={t("reader.previous")}
            disabled={!ready}
          >
            <Icon name="back" />
          </button>
        )}
        <button className="pt-button secondary" onClick={open}>
          <Icon name="book" /> {t("home.openInReader")}
        </button>
        {goesLive && (
          <button
            className="pt-hero-turn"
            onClick={turnNext}
            aria-label={t("reader.next")}
            aria-busy={turnWhenReady}
          >
            <Icon name="next" />
          </button>
        )}
      </div>
    </div>
  );
}
