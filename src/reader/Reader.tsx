import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { runningHeads } from "../book/runningHeads.ts";
import { unitCount, type Book, type Location, type Target } from "../book/types.ts";
import type { SearchHit } from "../search/search.ts";
import { ShareMenu } from "../share/ShareMenu.tsx";
import { usePerformance } from "../perf/usePerformance.ts";
import { Icon } from "../ui/Icon.tsx";
import { ChromeIcon } from "./ChromeIcons.tsx";
import { copyAsPlainText } from "./copyText.ts";
import { Drawer } from "./Drawer.tsx";
import { isMiddleThird, revealOnPointer } from "./immersive.ts";
import { PagedBookView } from "./PagedBookView.tsx";
import { PagedScrollView } from "./PagedScrollView.tsx";
import { ReflowBookView } from "./ReflowBookView.tsx";
import { ReflowScrollView } from "./ReflowScrollView.tsx";
import { SearchPanel } from "./SearchPanel.tsx";
import { SettingsPanel } from "./SettingsPanel.tsx";
import { geometryOptions, typographyKey, typographyStyle, useSettings } from "./settings.ts";
import { TocPanel } from "./TocPanel.tsx";
import { useFullscreen } from "./useFullscreen.ts";
import type { Highlight, ViewHandle, ViewPosition } from "./view.ts";

type Panel = "toc" | "search" | "settings" | null;

const SAVE_DELAY_MS = 600;

export function Reader({
  book,
  initial,
  onBack,
  onProgress,
  source,
  embed,
}: {
  book: Book;
  initial: Location;
  onBack(): void;
  onProgress(location: Location, fraction: number): void;
  source?: { url: string };
  embed?: boolean;
}) {
  const [settings, updateSettings] = useSettings();
  const [panel, setPanel] = useState<Panel>(null);
  const [position, setPosition] = useState<ViewPosition>({ location: initial, fraction: 0 });
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [query, setQuery] = useState("");
  const [scrub, setScrub] = useState<number | null>(null);
  const [focus, setFocus] = useState(false);
  const [peek, setPeek] = useState(false);
  const light = usePerformance(settings.performance);
  const fullscreen = useFullscreen();
  const view = useRef<ViewHandle>(null);
  const latest = useRef(initial);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  const heads = useMemo(() => (book.kind === "reflow" ? runningHeads(book) : []), [book]);
  const unitLabel = useCallback(
    (unit: number) => (book.kind === "paged" ? `Page ${unit + 1}` : (heads[unit] ?? `Section ${unit + 1}`)),
    [book, heads],
  );
  const textOf = useCallback(
    (unit: number) => (book.kind === "paged" ? book.pageText(unit) : book.chapters[unit]!.text),
    [book],
  );

  useEffect(() => {
    const timer = setTimeout(
      () => onProgressRef.current(position.location, position.fraction),
      SAVE_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [position]);

  const onPosition = useCallback((next: ViewPosition) => {
    latest.current = next.location;
    setPosition(next);
  }, []);

  const closeOnSmall = () => {
    if (window.innerWidth < 900) setPanel(null);
  };

  const goToTarget = (target: Target) => {
    view.current?.navigate({ kind: "target", target });
    closeOnSmall();
  };

  const goToHit = (hit: SearchHit) => {
    setHighlight({ unit: hit.unit, start: hit.start, end: hit.end });
    view.current?.navigate({ kind: "text", unit: hit.unit, start: hit.start, end: hit.end });
    closeOnSmall();
  };

  const toggleFocus = useCallback(() => {
    setFocus((previous) => !previous);
    setPeek(false);
  }, []);

  useEffect(() => {
    if (!focus) return;
    const onMove = (event: MouseEvent) =>
      setPeek((shown) => revealOnPointer(event.clientY, window.innerHeight, shown));
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, [focus]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setPanel("search");
        return;
      }
      if (event.key.toLowerCase() === "f" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        toggleFocus();
        return;
      }
      if (event.key === "Escape") {
        if (panel) setPanel(null);
        else if (focus) setPeek(true);
      }
      if (settings.view !== "book" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "ArrowRight" || event.key === "PageDown" || event.key === " ") {
        event.preventDefault();
        view.current?.next();
      }
      if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        view.current?.prev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settings.view, focus, panel, toggleFocus]);

  const viewProps = { initial: latest.current, onPosition, ref: view };
  const typography = typographyKey(settings);
  const geometry = useMemo(() => geometryOptions(settings), [typography]);
  const barsHidden = focus && !peek && panel !== "settings";
  const style = typographyStyle(settings) as CSSProperties;
  const units = unitCount(book);
  const percent = Math.round((scrub ?? position.fraction) * 100);
  const subtitle = position.label ?? unitLabel(position.location.unit);
  const where =
    book.kind === "paged" && position.page !== undefined
      ? `Page ${position.page + 1} of ${book.pageCount}`
      : settings.view === "book" && position.pages
        ? `${position.page === 0 ? "Cover" : `Page ${position.page}`} of ${position.pages - 2}`
        : `${percent}%`;

  return (
    <div
      className={`pt-reader theme-${settings.theme} view-${settings.view} font-${settings.font}${embed ? " embed" : ""}${focus ? " focus" : ""}${barsHidden ? " bars-hidden" : ""}${light ? " perf-light" : ""}`}
      onCopy={copyAsPlainText}
      style={style}
    >
      {book.kind === "reflow" && <style>{book.css}</style>}
      <header className="pt-topbar">
        <button className="pt-icon-button" onClick={onBack} aria-label="Back to library">
          <Icon name="back" />
        </button>
        <div className="pt-title">
          <strong>{book.title}</strong>
          {subtitle !== book.title && <span>{subtitle}</span>}
        </div>
        <div className="pt-actions">
          <button
            className={`pt-icon-button${panel === "toc" ? " active" : ""}`}
            onClick={() => setPanel(panel === "toc" ? null : "toc")}
            aria-label="Contents"
            title="Contents"
          >
            <Icon name="toc" />
          </button>
          <button
            className={`pt-icon-button${panel === "search" ? " active" : ""}`}
            onClick={() => setPanel(panel === "search" ? null : "search")}
            aria-label="Search"
            title="Search (Ctrl+F)"
          >
            <Icon name="search" />
          </button>
          <button
            className={`pt-icon-button${focus ? " active" : ""}`}
            onClick={toggleFocus}
            aria-label="Focus mode"
            aria-pressed={focus}
            title="Focus mode (F)"
          >
            <ChromeIcon name="focus" />
          </button>
          {fullscreen.supported && (
            <button
              className={`pt-icon-button${fullscreen.active ? " active" : ""}`}
              onClick={fullscreen.toggle}
              aria-label="Fullscreen"
              aria-pressed={fullscreen.active}
              title="Fullscreen"
            >
              <ChromeIcon name={fullscreen.active ? "exitFullscreen" : "fullscreen"} />
            </button>
          )}
          <div className="pt-view-switch" role="group" aria-label="View">
            <button
              className={settings.view === "book" ? "active" : ""}
              onClick={() => updateSettings({ view: "book" })}
              aria-pressed={settings.view === "book"}
              title="Book with page turns"
            >
              <Icon name="book" />
              <span>Book</span>
            </button>
            <button
              className={settings.view === "scroll" ? "active" : ""}
              onClick={() => updateSettings({ view: "scroll" })}
              aria-pressed={settings.view === "scroll"}
              title="Continuous web view"
            >
              <Icon name="scroll" />
              <span>Scroll</span>
            </button>
          </div>
          <ShareMenu title={book.title} sourceUrl={source?.url} location={position.location} embed={embed} />
          <button
            className={`pt-icon-button${panel === "settings" ? " active" : ""}`}
            onClick={() => setPanel(panel === "settings" ? null : "settings")}
            aria-label="Reading settings"
            title="Reading settings"
          >
            <Icon name="type" />
          </button>
        </div>
        {panel === "settings" && (
          <SettingsPanel settings={settings} reflow={book.kind === "reflow"} onChange={updateSettings} />
        )}
      </header>

      <main
        className="pt-stage"
        key={settings.view}
        onClick={(event) => {
          if (!focus || (event.target instanceof Element && event.target.closest("a"))) return;
          if (isMiddleThird(event.clientX, window.innerWidth)) setPeek((shown) => !shown);
        }}
      >
        {book.kind === "reflow" && settings.view === "book" && (
          <ReflowBookView
            book={book}
            typography={typography}
            geometry={geometry}
            turn={settings.pageTurn}
            light={light}
            highlight={highlight}
            {...viewProps}
          />
        )}
        {book.kind === "reflow" && settings.view === "scroll" && (
          <ReflowScrollView book={book} highlight={highlight} {...viewProps} />
        )}
        {book.kind === "paged" && settings.view === "book" && (
          <PagedBookView
            book={book}
            geometry={geometry}
            turn={settings.pageTurn}
            light={light}
            {...viewProps}
          />
        )}
        {book.kind === "paged" && settings.view === "scroll" && (
          <PagedScrollView book={book} columnWidth={settings.columnWidth} light={light} {...viewProps} />
        )}
      </main>

      <footer className="pt-bottombar">
        <button className="pt-icon-button" onClick={() => view.current?.prev()} aria-label="Previous page">
          <Icon name="back" />
        </button>
        <input
          className="pt-progress"
          type="range"
          min={0}
          max={1000}
          value={Math.round((scrub ?? position.fraction) * 1000)}
          aria-label="Position in book"
          style={{ "--pt-fill": `${(scrub ?? position.fraction) * 100}%` } as CSSProperties}
          onChange={(event) => setScrub(Number(event.target.value) / 1000)}
          onPointerUp={() => {
            if (scrub !== null) view.current?.seek(scrub);
            setScrub(null);
          }}
          onKeyUp={() => {
            if (scrub !== null) view.current?.seek(scrub);
            setScrub(null);
          }}
        />
        <span className="pt-where">{where}</span>
        <button className="pt-icon-button" onClick={() => view.current?.next()} aria-label="Next page">
          <Icon name="next" />
        </button>
      </footer>

      <Drawer open={panel === "toc"} side="left" title="Contents" onClose={() => setPanel(null)}>
        <TocPanel toc={book.toc} currentUnit={position.location.unit} onSelect={goToTarget} />
      </Drawer>
      <Drawer open={panel === "search"} side="right" title="Search" onClose={() => setPanel(null)}>
        <SearchPanel
          count={units}
          textOf={textOf}
          unitLabel={unitLabel}
          query={query}
          onQuery={(value) => {
            setQuery(value);
            if (!value) setHighlight(null);
          }}
          onSelect={goToHit}
        />
      </Drawer>
    </div>
  );
}
