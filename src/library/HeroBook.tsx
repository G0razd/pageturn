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

const IDLE_TIMEOUT_MS = 1500;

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

function whenIdle(run: () => void): () => void {
  if ("requestIdleCallback" in window) {
    const handle = window.requestIdleCallback(run, { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback(handle);
  }
  const timer = setTimeout(run, 200);
  return () => clearTimeout(timer);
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
  const [live, setLive] = useState<Live | null>(null);
  const [ready, setReady] = useState(false);
  const book = useRef<HeroLiveBookHandle>(null);
  const location = useRef<Location>({ unit: 0, progress: 0 });

  useEffect(() => {
    if (!goesLive) return;
    let cancelled = false;
    const cancelIdle = whenIdle(() => {
      loadLive().then(
        (loaded) => {
          if (!cancelled) setLive(loaded);
        },
        () => {
          if (!cancelled) setGoesLive(false);
        },
      );
    });
    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [goesLive]);

  const open = () => onOpen(live ? { file: live.file, at: turnedPlace(location.current) } : undefined);
  const LiveBook = live?.Book;

  return (
    <div className={`pt-hero-art${ready ? " live" : ""}`}>
      <div className="pt-hero-stage" role="group" aria-label={t("home.sample")}>
        <div
          className="pt-hero-book"
          onClick={ready ? undefined : open}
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
            onClick={() => book.current?.next()}
            aria-label={t("reader.next")}
            disabled={!ready}
          >
            <Icon name="next" />
          </button>
        )}
      </div>
    </div>
  );
}
