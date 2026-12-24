import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { shownTitle } from "../book/displayTitle.ts";
import { UNWRAPPED_TABLE_CSS } from "../book/layoutTables.ts";
import { runningHeads } from "../book/runningHeads.ts";
import { unitCount, type Book, type Location, type Target } from "../book/types.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { formatPercent } from "../i18n/translate.ts";
import type { SearchHit } from "../search/search.ts";
import { ExportPanel } from "../export/ExportPanel.tsx";
import { exportFormats } from "../export/formats.ts";
import { runExport } from "../export/runExport.ts";
import { useExport } from "../export/useExport.ts";
import { ShareMenu } from "../share/ShareMenu.tsx";
import { TextRulesPanel } from "../textRules/TextRulesPanel.tsx";
import { useTextRules } from "../textRules/useTextRules.ts";
import { SelectionBar } from "../lookup/SelectionBar.tsx";
import { usePerformance } from "../perf/usePerformance.ts";
import { Icon } from "../ui/Icon.tsx";
import { useViewportWidth } from "../ui/useViewportWidth.ts";
import { ChromeIcon } from "./ChromeIcons.tsx";
import { ActionButton, MoreMenu } from "./MoreMenu.tsx";
import { topbarActions, TOPBAR_ACTIONS, type TopbarAction } from "./topbar.ts";
import { copyAsPlainText } from "./copyText.ts";
import { Drawer } from "./Drawer.tsx";
import { isMiddleThird, revealOnPointer } from "./immersive.ts";
import { PagedBookView } from "./PagedBookView.tsx";
import { PagedScrollView } from "./PagedScrollView.tsx";
import { ReflowBookView } from "./ReflowBookView.tsx";
import { ReflowScrollView } from "./ReflowScrollView.tsx";
import { positionSaver } from "./positionSaver.ts";
import { SearchPanel } from "./SearchPanel.tsx";
import { SettingsPanel } from "./SettingsPanel.tsx";
import { ReaderNotice } from "./ReaderNotice.tsx";
import { TextFixNotice } from "./TextFixNotice.tsx";
import { bookTypeCss, settingsPatch, shownSettings } from "./layoutMode.ts";
import {
  geometryOptions,
  typographyKey,
  typographyStyle,
  useSettings,
  type ReaderSettings,
} from "./settings.ts";
import { TocPanel } from "./TocPanel.tsx";
import { useBookColors } from "./useBookColors.ts";
import { useFullscreen } from "./useFullscreen.ts";
import type { Highlight, ViewHandle, ViewPosition } from "./view.ts";

type Panel = "toc" | "search" | "export" | "fixText" | "settings" | null;

export function Reader({
  book,
  bookId,
  initial,
  onBack,
  onProgress,
  source,
  originalFile,
  embed,
}: {
  book: Book;
  bookId?: string;
  initial: Location;
  onBack(): void;
  onProgress(location: Location, fraction: number): void;
  source?: { url: string };
  originalFile?: Blob;
  embed?: boolean;
}) {
  const t = useT();
  const [saved, updateSettings] = useSettings();
  const reflow = book.kind === "reflow";
  const bookScale = reflow ? book.textScale : undefined;
  const settings = useMemo(
    () => (reflow ? shownSettings(saved, bookScale) : saved),
    [reflow, saved, bookScale],
  );
  const changeSettings = (change: Partial<ReaderSettings>) =>
    updateSettings(reflow ? settingsPatch(saved, change, bookScale) : change);
  const typeCss = reflow ? bookTypeCss(book, settings) : "";
  const [panel, setPanel] = useState<Panel>(null);
  const [position, setPosition] = useState<ViewPosition>({ location: initial, fraction: 0 });
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [query, setQuery] = useState("");
  const [scrub, setScrub] = useState<number | null>(null);
  const [focus, setFocus] = useState(false);
  const textFix = book.textFix;
  const [textFixOn, setTextFixOn] = useState(textFix?.isEnabled() ?? false);
  const textRules = useTextRules(book, bookId);
  const textVersion = `${textFixOn}-${textRules.version}`;
  const root = useRef<HTMLDivElement>(null);
  const colorCss = useBookColors(book, settings, textVersion, root);
  const [peek, setPeek] = useState(false);
  const light = usePerformance(settings.performance);
  const fullscreen = useFullscreen();
  const viewportWidth = useViewportWidth();
  const exporter = useExport();
  const formats = useMemo(
    () => exportFormats(book).filter((format) => format !== "pdf-original" || originalFile),
    [book, originalFile],
  );
  const view = useRef<ViewHandle>(null);
  const latest = useRef(initial);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  const heads = useMemo(
    () => (book.kind === "reflow" ? runningHeads(book) : []),
    [book, textFixOn, textRules.version],
  );
  const unitLabel = useCallback(
    (unit: number) =>
      book.kind === "paged"
        ? t("reader.page", { page: unit + 1 })
        : (heads[unit] ?? t("reader.section", { section: unit + 1 })),
    [book, heads, t],
  );
  const textOf = useCallback(
    (unit: number) => (book.kind === "paged" ? book.pageText(unit) : book.chapters[unit]!.text),
    [book],
  );

  const [saver] = useState(() =>
    positionSaver<ViewPosition>((next) => onProgressRef.current(next.location, next.fraction)),
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") saver.flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      saver.flush();
    };
  }, [saver]);

  const onPosition = useCallback(
    (next: ViewPosition) => {
      latest.current = next.location;
      saver.report(next);
      setPosition(next);
    },
    [saver],
  );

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
  const percent = formatPercent(scrub ?? position.fraction);
  const title = shownTitle(book.title, settings.cleanTitles);
  const subtitle = position.label ?? unitLabel(position.location.unit);
  const where =
    book.kind === "paged" && position.page !== undefined
      ? t("reader.pageOf", { page: position.page + 1, total: book.pageCount })
      : settings.view === "book" && position.pages
        ? position.page === 0
          ? t("reader.coverOf", { total: position.pages - 2 })
          : t("reader.pageOf", { page: position.page ?? 0, total: position.pages - 2 })
        : percent;

  const available = TOPBAR_ACTIONS.filter(
    (action) =>
      (action !== "fullscreen" || fullscreen.supported) &&
      (action !== "export" || !embed) &&
      (action !== "fixText" || (!embed && book.kind === "reflow")),
  );
  const topbar = topbarActions(viewportWidth, available);
  const togglePanel = (name: NonNullable<Panel>) => setPanel(panel === name ? null : name);

  const renderAction = (action: TopbarAction, labelled: boolean) => {
    switch (action) {
      case "toc":
        return (
          <ActionButton
            key={action}
            labelled={labelled}
            active={panel === "toc"}
            label={t("reader.contents")}
            title={t("reader.contents")}
            icon={<Icon name="toc" />}
            onClick={() => togglePanel("toc")}
          />
        );
      case "search":
        return (
          <ActionButton
            key={action}
            labelled={labelled}
            active={panel === "search"}
            label={t("reader.search")}
            title={t("reader.searchTitle")}
            icon={<Icon name="search" />}
            onClick={() => togglePanel("search")}
          />
        );
      case "focus":
        return (
          <ActionButton
            key={action}
            labelled={labelled}
            active={focus}
            pressed={focus}
            label={t("reader.focus")}
            title={t("reader.focusTitle")}
            icon={<ChromeIcon name="focus" />}
            onClick={toggleFocus}
          />
        );
      case "fullscreen":
        return (
          <ActionButton
            key={action}
            labelled={labelled}
            active={fullscreen.active}
            pressed={fullscreen.active}
            label={t("reader.fullscreen")}
            title={t("reader.fullscreen")}
            icon={<ChromeIcon name={fullscreen.active ? "exitFullscreen" : "fullscreen"} />}
            onClick={fullscreen.toggle}
          />
        );
      case "view":
        return (
          <div key={action} className="pt-view-switch" role="group" aria-label={t("reader.view")}>
            <button
              className={settings.view === "book" ? "active" : ""}
              onClick={() => updateSettings({ view: "book" })}
              aria-pressed={settings.view === "book"}
              title={t("reader.viewBookTitle")}
            >
              <Icon name="book" />
              <span>{t("reader.viewBook")}</span>
            </button>
            <button
              className={settings.view === "scroll" ? "active" : ""}
              onClick={() => updateSettings({ view: "scroll" })}
              aria-pressed={settings.view === "scroll"}
              title={t("reader.viewScrollTitle")}
            >
              <Icon name="scroll" />
              <span>{t("reader.viewScroll")}</span>
            </button>
          </div>
        );
      case "export":
        return (
          <ActionButton
            key={action}
            labelled={labelled}
            active={panel === "export"}
            label={t("export.button")}
            title={t("export.button")}
            icon={<Icon name="download" />}
            onClick={() => togglePanel("export")}
          />
        );
      case "fixText":
        return (
          <ActionButton
            key={action}
            labelled={labelled}
            active={panel === "fixText"}
            label={t("rules.button")}
            title={t("rules.buttonTitle")}
            icon={<Icon name="fix" />}
            onClick={() => togglePanel("fixText")}
          />
        );
      case "share":
        return (
          <ShareMenu
            key={action}
            title={book.title}
            sourceUrl={source?.url}
            location={position.location}
            embed={embed}
            labelled={labelled}
          />
        );
      case "settings":
        return (
          <ActionButton
            key={action}
            labelled={labelled}
            active={panel === "settings"}
            label={t("reader.settings")}
            title={t("reader.settings")}
            icon={<Icon name="type" />}
            onClick={() => togglePanel("settings")}
          />
        );
    }
  };

  return (
    <div
      className={`pt-reader theme-${settings.theme} view-${settings.view} font-${settings.font}${embed ? " embed" : ""}${focus ? " focus" : ""}${barsHidden ? " bars-hidden" : ""}${light ? " perf-light" : ""}${settings.bookCase ? "" : " case-off"}${reflow ? ` layout-${settings.layout}` : ""}`}
      ref={root}
      onCopy={copyAsPlainText}
      style={style}
    >
      {book.kind === "reflow" && <style>{`${UNWRAPPED_TABLE_CSS}${book.css}`}</style>}
      {typeCss && <style>{typeCss}</style>}
      {colorCss && <style>{colorCss}</style>}
      <header className="pt-topbar">
        <button className="pt-icon-button" onClick={onBack} aria-label={t("reader.back")}>
          <Icon name="back" />
        </button>
        <div className="pt-title">
          <strong>{title}</strong>
          {subtitle !== book.title && subtitle !== title && <span>{subtitle}</span>}
        </div>
        <div className="pt-actions">
          {topbar.inline.map((action) => renderAction(action, false))}
          {topbar.menu.length > 0 && (
            <MoreMenu>{topbar.menu.map((action) => renderAction(action, true))}</MoreMenu>
          )}
        </div>
      </header>

      {panel === "settings" && (
        <SettingsPanel settings={settings} reflow={reflow} onChange={changeSettings} />
      )}

      <main
        className="pt-stage"
        key={`${settings.view}-${textVersion}`}
        onClick={(event) => {
          if (
            !focus ||
            event.defaultPrevented ||
            (event.target instanceof Element && event.target.closest("a"))
          )
            return;
          if (isMiddleThird(event.clientX, window.innerWidth)) setPeek((shown) => !shown);
        }}
      >
        {book.kind === "reflow" && book.notice && (
          <ReaderNotice>
            <span>{book.notice}</span>
          </ReaderNotice>
        )}
        {textFix && (
          <TextFixNotice
            paged={book.kind === "paged"}
            enabled={textFixOn}
            onChange={(enabled) => {
              textFix.setEnabled(enabled);
              textRules.rebase();
              setTextFixOn(enabled);
            }}
          />
        )}
        {book.kind === "reflow" && settings.view === "book" && (
          <ReflowBookView
            book={book}
            typography={typography}
            geometry={geometry}
            turn={settings.pageTurn}
            light={light}
            parallax={settings.parallax}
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
            parallax={settings.parallax}
            {...viewProps}
          />
        )}
        {book.kind === "paged" && settings.view === "scroll" && (
          <PagedScrollView book={book} columnWidth={settings.columnWidth} light={light} {...viewProps} />
        )}
      </main>

      <footer className="pt-bottombar">
        <button
          className="pt-icon-button"
          onClick={() => view.current?.prev()}
          aria-label={t("reader.previous")}
        >
          <Icon name="back" />
        </button>
        <input
          className="pt-progress"
          type="range"
          min={0}
          max={1000}
          value={Math.round((scrub ?? position.fraction) * 1000)}
          aria-label={t("reader.position")}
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
        <button className="pt-icon-button" onClick={() => view.current?.next()} aria-label={t("reader.next")}>
          <Icon name="next" />
        </button>
      </footer>

      <Drawer
        open={panel === "toc"}
        side="left"
        title={t("reader.contents")}
        closeLabel={t("reader.closeContents")}
        onClose={() => setPanel(null)}
      >
        <TocPanel toc={book.toc} currentUnit={position.location.unit} onSelect={goToTarget} />
      </Drawer>
      <Drawer
        open={panel === "search"}
        side="right"
        title={t("reader.search")}
        closeLabel={t("reader.closeSearch")}
        onClose={() => setPanel(null)}
      >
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
      <Drawer
        open={panel === "export"}
        side="right"
        title={t("export.dialog")}
        closeLabel={t("export.close")}
        onClose={() => setPanel(null)}
      >
        <ExportPanel
          formats={formats}
          state={exporter.state}
          onRun={(format) =>
            exporter.start(format, (context) => runExport(book, format, { originalFile, ...context }))
          }
          onCancel={exporter.cancel}
        />
      </Drawer>
      {textRules.base && (
        <Drawer
          open={panel === "fixText"}
          side="right"
          title={t("rules.dialog")}
          closeLabel={t("rules.close")}
          onClose={() => setPanel(null)}
        >
          <TextRulesPanel
            key={textRules.loaded ? "ready" : "loading"}
            base={textRules.base}
            unit={position.location.unit}
            sets={textRules.sets}
            bookId={bookId}
            language={book.language}
            format={book.format}
            encoding={textFix ? `${String(textFix.fix)} (${textFixOn ? "on" : "off"})` : "none detected"}
            onSave={textRules.save}
            onRemove={textRules.remove}
          />
        </Drawer>
      )}
      <SelectionBar language={book.language} />
    </div>
  );
}
