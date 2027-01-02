import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { copyAllText } from "../export/download.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { plainCopyText } from "../reader/copyText.ts";
import { ReaderNotice } from "../reader/ReaderNotice.tsx";
import { selectionText } from "../reader/selectionText.ts";
import { offsetsIn } from "../reader/textRange.ts";
import { contributions, type ActivePlugin } from "./registry.ts";
import {
  SELECTION_MAX_CHARS,
  normalizeSelection,
  placeFloating,
  relativeTo,
  type AnchorRect,
} from "./selection.ts";
import type { TextSelection } from "./types.ts";
import "./selection.css";

const HOST_SELECTOR = ".flip-page, .pt-scroll-article, .textLayer";
const UNIT_SELECTOR = ".pt-columns[data-unit], .pt-scroll-chapter[data-unit]";
const SELECTION_UI = "[data-selection-ui]";
const SETTLE_MS = 220;
const CARD_SIZE = { width: 360, height: 300 };
const PHONE_WIDTH = 640;

type Action = ReturnType<typeof contributions<"selectionActions">>[number];

interface Snapshot {
  selection: TextSelection;
  rect: AnchorRect;
  area: { width: number; height: number };
}

function readSelection(reader: HTMLElement | null): Snapshot | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const element = node instanceof Element ? node : node.parentElement;
  if (!element?.closest(HOST_SELECTOR) || !reader?.contains(element)) return null;
  const text = normalizeSelection(selectionText(selection));
  if (!text || text.length > SELECTION_MAX_CHARS) return null;
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  const box = reader.getBoundingClientRect();
  const chapter = element.closest<HTMLElement>(UNIT_SELECTOR);
  const offsets = chapter && offsetsIn(chapter, range);
  return {
    selection: { text, span: offsets ? { unit: Number(chapter.dataset.unit), ...offsets } : undefined },
    rect: relativeTo(rect, box),
    area: { width: box.width, height: box.height },
  };
}

function selectAgain(range: Range) {
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

const isCoarsePointer = () => window.matchMedia("(pointer: coarse)").matches;

const inSelectionUi = (event: Event) =>
  event.target instanceof Element && event.target.closest(SELECTION_UI) !== null;

export function SelectionBar({
  plugins,
  reader,
}: {
  plugins: readonly ActivePlugin[];
  reader: RefObject<HTMLElement | null>;
}) {
  const t = useT();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [request, setRequest] = useState<(Snapshot & { action: Action }) | null>(null);
  const [copyBlocked, setCopyBlocked] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const bar = useRef<HTMLDivElement>(null);

  const dismissBar = useCallback(() => setSnapshot(null), []);
  const closeCard = useCallback(() => setRequest(null), []);
  const actions = contributions(plugins, "selectionActions");

  useEffect(() => {
    let timer: number | undefined;
    let pointerDown = false;
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setSnapshot(readSelection(reader.current)), SETTLE_MS);
    };
    const onSelectionChange = () => {
      setSnapshot(null);
      if (!pointerDown && readSelection(reader.current)) settle();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (inSelectionUi(event)) return;
      pointerDown = true;
      setSnapshot(null);
    };
    const onPointerEnd = () => {
      if (!pointerDown) return;
      pointerDown = false;
      settle();
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      setSnapshot(null);
    };
    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerEnd, true);
    document.addEventListener("pointercancel", onPointerEnd, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", dismissBar);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerEnd, true);
      document.removeEventListener("pointercancel", onPointerEnd, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", dismissBar);
    };
  }, [dismissBar, reader]);

  useEffect(() => {
    if (!request) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!inSelectionUi(event)) setRequest(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [request]);

  const run = (action: Action) => {
    if (!snapshot) return;
    action.run?.(snapshot.selection);
    setRequest(action.Card ? { ...snapshot, action } : null);
    setSnapshot(null);
  };

  const copy = () => {
    if (!snapshot) return;
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    setSnapshot(null);
    setCopyBlocked(false);
    copyAllText(plainCopyText(snapshot.selection.text)).catch(() => {
      if (range) selectAgain(range);
      setCopyBlocked(true);
    });
  };

  const canRun = (action: Action) => !snapshot || (action.isAvailable?.(snapshot.selection) ?? true);

  const onKeyRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  onKeyRef.current = (event) => {
    if (event.key === "Escape") {
      setSnapshot(null);
      setRequest(null);
      return;
    }
    if (!snapshot || event.ctrlKey || event.metaKey || event.altKey) return;
    const action = actions.find((item) => item.shortcut?.toLowerCase() === event.key.toLowerCase());
    if (!action || !canRun(action)) return;
    event.preventDefault();
    event.stopPropagation();
    run(action);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => onKeyRef.current(event);
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  useLayoutEffect(() => {
    if (!snapshot || !bar.current) {
      setPosition(null);
      return;
    }
    const { width, height } = bar.current.getBoundingClientRect();
    const placed = placeFloating(
      snapshot.rect,
      { width, height },
      snapshot.area,
      isCoarsePointer() ? "below" : "above",
    );
    setPosition({ left: placed.left, top: placed.top });
  }, [snapshot]);

  const cardStyle: CSSProperties | undefined =
    request && request.area.width >= PHONE_WIDTH
      ? placeFloating(
          request.rect,
          { width: Math.min(CARD_SIZE.width, request.area.width - 16), height: CARD_SIZE.height },
          request.area,
          "below",
        )
      : undefined;
  const Card = request?.action.Card;

  return (
    <>
      {snapshot && (
        <div
          className="pt-selection-bar"
          role="toolbar"
          aria-label={t("lookup.barLabel")}
          ref={bar}
          style={position ?? { visibility: "hidden" }}
          onPointerDown={(event) => event.preventDefault()}
          data-selection-ui
        >
          {actions.map((action) => (
            <button
              key={action.key}
              disabled={!canRun(action)}
              onClick={() => run(action)}
              aria-label={action.plugin.reader.t(action.description ?? action.label)}
            >
              {action.plugin.reader.t(action.label)}
            </button>
          ))}
          <button onClick={copy} aria-label={t("lookup.copyLabel")}>
            {t("lookup.copy")}
          </button>
        </div>
      )}
      {copyBlocked && (
        <ReaderNotice urgent onClose={() => setCopyBlocked(false)}>
          <span>{t("lookup.copyBlocked")}</span>
        </ReaderNotice>
      )}
      {request && Card && (
        <div className="pt-selection-card" style={cardStyle} data-selection-ui>
          <Card
            key={`${request.action.key} ${request.selection.text}`}
            selection={request.selection}
            close={closeCard}
          />
        </div>
      )}
    </>
  );
}
