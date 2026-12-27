import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { shownTitle } from "../book/displayTitle.ts";
import { UNWRAPPED_TABLE_CSS } from "../book/layoutTables.ts";
import { runningHeads } from "../book/runningHeads.ts";
import type { Book, Location, Target } from "../book/types.ts";
import { useLocale, useT } from "../i18n/I18nProvider.tsx";
import { formatPercent } from "../i18n/translate.ts";
import { ExportPanel } from "../export/ExportPanel.tsx";
import { exportFormats } from "../export/formats.ts";
import { isPicturesOnly } from "../export/printOptions.ts";
import { runExport } from "../export/runExport.ts";
import { useExport } from "../export/useExport.ts";
import { ShareMenu } from "../share/ShareMenu.tsx";
import { TextRulesPanel } from "../textRules/TextRulesPanel.tsx";
import { useRuleDraft } from "../textRules/useRuleDraft.ts";
import { useTextRules } from "../textRules/useTextRules.ts";
import { BUILT_IN_PLUGINS } from "../plugins/builtIn.ts";
import { contributionKey, contributions, matchShortcut } from "../plugins/registry.ts";
import { SelectionBar } from "../plugins/SelectionBar.tsx";
import type { ReaderPlugin } from "../plugins/types.ts";
import { usePlugins } from "../plugins/usePlugins.ts";
import { usePerformance } from "../perf/usePerformance.ts";
import { Icon } from "../ui/Icon.tsx";
import { ChromeIcon } from "./ChromeIcons.tsx";
import { ActionButton, MoreMenu } from "./MoreMenu.tsx";
import { topbarItems, topbarLayout, type TopbarAction } from "./topbar.ts";
import { copyAsPlainText } from "./copyText.ts";
import { Drawer } from "./Drawer.tsx";
import { isTextField } from "./textField.ts";
import { keyStep, pageStep } from "./pageKeys.ts";
import { isMiddleThird, isOver, revealOnPointer } from "./immersive.ts";
import { useKeyScope } from "./keyScope.ts";
import { PagedBookView } from "./PagedBookView.tsx";
import { PagedScrollView } from "./PagedScrollView.tsx";
import { ReflowBookView } from "./ReflowBookView.tsx";
import { ReflowScrollView } from "./ReflowScrollView.tsx";
import { positionSaver } from "./positionSaver.ts";
import { SettingsPanel } from "./SettingsPanel.tsx";
import { ReaderNotice } from "./ReaderNotice.tsx";
import { bookTypeCss, resolveAuto, settingsPatch, shownSettings } from "./layoutMode.ts";
import {
  geometryOptions,
  themeStyle,
  typographyKey,
  typographyStyle,
  useSettings,
  shownLimits,
  withinLimits,
  type SavedSettings,
} from "./settings.ts";
import { useElementSize } from "./useElementSize.ts";
import { TocPanel } from "./TocPanel.tsx";
import { useBookColors } from "./useBookColors.ts";
import { useBoxSize } from "./useBoxSize.ts";
import { useFullscreen } from "./useFullscreen.ts";
import type { ViewHandle, ViewPosition } from "./view.ts";

const hiddenActions = (
  hide: readonly TopbarAction[],
  states: Partial<Record<TopbarAction, boolean>>,
): TopbarAction[] => [...hide, ...(Object.keys(states) as TopbarAction[]).filter((action) => states[action])];

export function Reader({
  book,
  bookId,
  initial,
  onBack,
  onProgress,
  source,
  originalFile,
  embed,
  contained = false,
  hide = [],
  plugins = BUILT_IN_PLUGINS,
  problem,
}: {
  book: Book;
  bookId?: string;
  initial: Location;
  onBack?(): void;
  onProgress(location: Location, fraction: number): void;
  source?: { url: string };
  originalFile?: Blob;
  embed?: boolean;
  contained?: boolean;
  hide?: readonly TopbarAction[];
  plugins?: readonly ReaderPlugin[];
  problem?: { text: string; onClose(): void };
}) {
  const t = useT();
  const { locale } = useLocale();
  const [saved, updateSettings] = useSettings();
  const reflow = book.kind === "reflow";
  const bookScale = reflow ? book.textScale : undefined;
  const textFix = book.textFix;
  const [textRefreshes, setTextRefreshes] = useState(0);
  const textRules = useTextRules(book, bookId);
  const ruleDraft = useRuleDraft(textRules.sets, bookId, reflow ? book.language : undefined);
  const textVersion = `${textRefreshes}-${textRules.version}`;
  const root = useRef<HTMLDivElement>(null);
  const box = useBoxSize(root);
  const screen = useMemo(() => ({ ...box, view: saved.view }), [box, saved.view]);
  const wanted = useMemo(
    () => (reflow ? shownSettings(saved, bookScale, screen) : resolveAuto(saved, screen)),
    [reflow, saved, bookScale, screen],
  );
  const stage = useRef<HTMLElement>(null);
  const stageSize = useElementSize(stage, `${saved.view}-${textVersion}`) ?? box;
  const limits = shownLimits(wanted, stageSize);
  const settings = withinLimits(wanted, limits);
  const changeSettings = (change: Partial<SavedSettings>) =>
    updateSettings(reflow ? (stored) => settingsPatch(stored, change, bookScale, screen) : change);
  const typeCss = reflow ? bookTypeCss(book, settings) : "";
  const [panel, setPanel] = useState<string | null>(null);
  const [position, setPosition] = useState<ViewPosition>({ location: initial, fraction: 0 });
  const [scrub, setScrub] = useState<number | null>(null);
  const [focus, setFocus] = useState(false);
  const colorCss = useBookColors(book, settings, textVersion, root);
  const [peek, setPeek] = useState(false);
  const light = usePerformance(settings.performance);
  const fullscreen = useFullscreen(root, contained);
  const hearsKey = useKeyScope(root, contained);
  const exporter = useExport();
  const formats = useMemo(
    () => exportFormats(book).filter((format) => format !== "pdf-original" || originalFile),
    [book, originalFile],
  );
  const view = useRef<ViewHandle>(null);
  const latest = useRef(initial);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  const heads = useMemo(() => (book.kind === "reflow" ? runningHeads(book) : []), [book, textVersion]);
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
    if ((root.current?.clientWidth ?? 0) < 900) setPanel(null);
  };

  const goToTarget = (target: Target) => {
    view.current?.navigate({ kind: "target", target });
    closeOnSmall();
  };

  const { active, decorations, decorationRules } = usePlugins(plugins, {
    book,
    bookId,
    locale,
    position,
    textOf,
    unitLabel,
    navigate: (request) => {
      view.current?.navigate(request);
      closeOnSmall();
    },
    openPanel: setPanel,
    changeText: (change) => {
      textRules.changeBase(change);
      setTextRefreshes((count) => count + 1);
    },
  });
  const pluginButtons = contributions(active, "toolbar");
  const focusHidden = hide.includes("focus");

  const toggleFocus = useCallback(() => {
    setFocus((previous) => !previous);
    setPeek(false);
  }, []);

  useEffect(() => {
    if (!focus) return;
    const onMove = (event: MouseEvent) => {
      const area = root.current?.getBoundingClientRect();
      if (area && isOver(area, event.clientX, event.clientY))
        setPeek((shown) => revealOnPointer(event.clientY - area.top, area.height, shown));
    };
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, [focus]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTextField(event.target) || !hearsKey(event.target)) return;
      const shortcut = matchShortcut(
        active.flatMap(({ parts }) => parts.shortcuts ?? []),
        event,
      );
      if (shortcut) {
        event.preventDefault();
        shortcut.run();
        return;
      }
      if (
        event.key.toLowerCase() === "f" &&
        !focusHidden &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        toggleFocus();
        return;
      }
      if (event.key === "Escape") {
        if (panel) setPanel(null);
        else if (focus) setPeek(true);
      }
      const step = pageStep(event);
      if (!step) return;
      event.preventDefault();
      view.current?.[step]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus, panel, toggleFocus, active, hearsKey, focusHidden]);

  const viewProps = { initial: latest.current, onPosition, ref: view };
  const typography = typographyKey(wanted);
  const geometry = useMemo(() => geometryOptions(wanted), [typography]);
  const barsHidden = focus && !peek && panel !== "settings";
  const style = { ...typographyStyle(settings), ...themeStyle(settings) } as CSSProperties;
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

  const hidden = hiddenActions(hide, {
    fullscreen: !fullscreen.supported,
    export: embed,
    fixText: embed || book.kind !== "reflow",
  });
  const topbar = topbarLayout(box.width, topbarItems(hidden, pluginButtons));
  const togglePanel = (name: string) => setPanel(panel === name ? null : name);

  const renderCoreAction = (action: TopbarAction, labelled: boolean) => {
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

  const renderAction = (key: string, labelled: boolean) => {
    const button = pluginButtons.find((candidate) => candidate.key === key);
    if (!button) return renderCoreAction(key as TopbarAction, labelled);
    const { id, reader } = button.plugin;
    const opens = button.panel && contributionKey(id, button.panel);
    return (
      <ActionButton
        key={key}
        labelled={labelled}
        active={opens !== undefined && panel === opens}
        label={reader.t(button.label)}
        title={reader.t(button.title ?? button.label)}
        icon={button.icon}
        onClick={() => {
          button.onClick?.();
          if (opens) togglePanel(opens);
        }}
      />
    );
  };

  return (
    <div
      className={`pt-reader theme-${settings.theme} view-${settings.view} font-${settings.font}${embed ? " embed" : ""}${contained ? " contained" : ""}${focus ? " focus" : ""}${barsHidden ? " bars-hidden" : ""}${light ? " perf-light" : ""}${settings.bookCase ? "" : " case-off"}${reflow ? ` layout-${settings.layout}` : ""}`}
      ref={root}
      onCopy={copyAsPlainText}
      style={style}
    >
      {book.kind === "reflow" && <style>{`${UNWRAPPED_TABLE_CSS}${book.css}`}</style>}
      {typeCss && <style>{typeCss}</style>}
      {colorCss && <style>{colorCss}</style>}
      {decorationRules && <style>{decorationRules}</style>}
      <header className="pt-topbar">
        {onBack && (
          <button className="pt-icon-button" onClick={onBack} aria-label={t("reader.back")}>
            <Icon name="back" />
          </button>
        )}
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
        <SettingsPanel
          settings={settings}
          saved={saved}
          limits={limits}
          reflow={reflow}
          plugins={active}
          onChange={changeSettings}
        />
      )}

      <main
        className="pt-stage"
        ref={stage}
        key={`${settings.view}-${textVersion}`}
        onClick={(event) => {
          if (
            !focus ||
            event.defaultPrevented ||
            (event.target instanceof Element && event.target.closest("a"))
          )
            return;
          const { left } = event.currentTarget.getBoundingClientRect();
          if (isMiddleThird(event.clientX - left, event.currentTarget.clientWidth))
            setPeek((shown) => !shown);
        }}
      >
        {book.kind === "reflow" && book.notice && (
          <ReaderNotice>
            <span>{book.notice}</span>
          </ReaderNotice>
        )}
        {active.map(({ id, parts: { Notice } }) => Notice && <Notice key={id} />)}
        {book.kind === "reflow" && settings.view === "book" && (
          <ReflowBookView
            book={book}
            typography={typography}
            geometry={geometry}
            turn={settings.pageTurn}
            light={light}
            focus={focus}
            parallax={settings.parallax}
            decorations={decorations}
            {...viewProps}
          />
        )}
        {book.kind === "reflow" && settings.view === "scroll" && (
          <ReflowScrollView book={book} typography={typography} decorations={decorations} {...viewProps} />
        )}
        {book.kind === "paged" && settings.view === "book" && (
          <PagedBookView
            decorations={decorations}
            book={book}
            geometry={geometry}
            turn={settings.pageTurn}
            light={light}
            focus={focus}
            parallax={settings.parallax}
            {...viewProps}
          />
        )}
        {book.kind === "paged" && settings.view === "scroll" && (
          <PagedScrollView
            book={book}
            columnWidth={settings.columnWidth}
            light={light}
            decorations={decorations}
            {...viewProps}
          />
        )}
        {problem && (
          <ReaderNotice stays urgent onClose={problem.onClose}>
            <span>{problem.text}</span>
          </ReaderNotice>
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
          onPointerUp={(event) => {
            if (scrub !== null) view.current?.seek(scrub);
            setScrub(null);
            event.currentTarget.blur();
          }}
          onKeyDown={(event) => {
            const step = keyStep(event);
            if (!step) return;
            event.preventDefault();
            view.current?.[step]();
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
        hearsKey={hearsKey}
        onClose={() => setPanel(null)}
      >
        <TocPanel toc={book.toc} currentUnit={position.location.unit} onSelect={goToTarget} />
      </Drawer>
      {contributions(active, "panels").map(({ key, plugin, title, closeLabel, side = "right", Content }) => (
        <Drawer
          key={key}
          open={panel === key}
          side={side}
          title={plugin.reader.t(title)}
          closeLabel={plugin.reader.t(closeLabel ?? "lookup.close")}
          hearsKey={hearsKey}
          onClose={() => setPanel(null)}
        >
          <Content />
        </Drawer>
      ))}
      <Drawer
        open={panel === "export"}
        side="right"
        title={t("export.dialog")}
        closeLabel={t("export.close")}
        hearsKey={hearsKey}
        onClose={() => setPanel(null)}
      >
        <ExportPanel
          formats={formats}
          pagesOnly={isPicturesOnly(book.format)}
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
          hearsKey={hearsKey}
          onClose={() => setPanel(null)}
        >
          <TextRulesPanel
            base={textRules.base}
            unit={position.location.unit}
            draft={ruleDraft}
            sets={textRules.sets}
            unusedSets={textRules.unusedSets}
            bookId={bookId}
            language={book.language}
            format={book.format}
            encoding={
              textFix ? `${String(textFix.fix)} (${textFix.isEnabled() ? "on" : "off"})` : "none detected"
            }
            onSave={textRules.save}
            onRemove={textRules.remove}
          />
        </Drawer>
      )}
      <SelectionBar plugins={active} reader={root} />
    </div>
  );
}
