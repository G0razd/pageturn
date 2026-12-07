import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { plainCopyText } from "../reader/copyText.ts";
import { LookupCard } from "./LookupCard.tsx";
import { detectLanguage, type LookupLanguage } from "./language.ts";
import type { LookupKind } from "./lookup.ts";
import {
  SELECTION_MAX_CHARS,
  lookupAvailability,
  normalizeSelection,
  placeFloating,
  type AnchorRect,
} from "./selection.ts";
import { lookupStrings } from "./strings.ts";
import "./lookup.css";

const HOST_SELECTOR = ".flip-page, .pt-scroll-article, .textLayer";
const SETTLE_MS = 220;
const CARD_SIZE = { width: 360, height: 300 };
const PHONE_WIDTH = 640;

interface Snapshot {
  text: string;
  rect: AnchorRect;
}

interface Request extends Snapshot {
  kind: LookupKind;
}

function readSelection(): Snapshot | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const element = node instanceof Element ? node : node.parentElement;
  if (!element?.closest(HOST_SELECTOR)) return null;
  const text = normalizeSelection(selection.toString());
  if (!text || text.length > SELECTION_MAX_CHARS) return null;
  const { top, bottom, left, right, width, height } = range.getBoundingClientRect();
  if (width === 0 && height === 0) return null;
  return { text, rect: { top, bottom, left, right } };
}

const isCoarsePointer = () => window.matchMedia("(pointer: coarse)").matches;

export function SelectionBar({ language }: { language?: string }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [request, setRequest] = useState<Request | null>(null);
  const [override, setOverride] = useState<LookupLanguage | null>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const bar = useRef<HTMLDivElement>(null);

  const dismissBar = useCallback(() => setSnapshot(null), []);
  const closeCard = useCallback(() => setRequest(null), []);

  useEffect(() => {
    let timer: number | undefined;
    let pointerDown = false;
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setSnapshot(readSelection()), SETTLE_MS);
    };
    const onSelectionChange = () => {
      setSnapshot(null);
      if (!pointerDown && readSelection()) settle();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-lookup-ui]")) return;
      pointerDown = true;
      setSnapshot(null);
    };
    const onPointerUp = () => {
      if (!pointerDown) return;
      pointerDown = false;
      settle();
    };
    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("scroll", dismissBar, true);
    window.addEventListener("resize", dismissBar);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      window.removeEventListener("scroll", dismissBar, true);
      window.removeEventListener("resize", dismissBar);
    };
  }, [dismissBar]);

  useEffect(() => {
    if (!request) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-lookup-ui]")) return;
      setRequest(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [request]);

  const open = useCallback(
    (kind: LookupKind) => {
      if (!snapshot) return;
      setOverride(null);
      setRequest({ kind, ...snapshot });
      setSnapshot(null);
    },
    [snapshot],
  );

  const copy = useCallback(() => {
    if (!snapshot) return;
    void navigator.clipboard?.writeText(plainCopyText(snapshot.text));
    setSnapshot(null);
  }, [snapshot]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSnapshot(null);
        setRequest(null);
        return;
      }
      if (!snapshot || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      const available = lookupAvailability(snapshot.text);
      if (key === "d" && available.define) open("define");
      if (key === "e" && available.explain) open("explain");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [snapshot, open]);

  useLayoutEffect(() => {
    if (!snapshot || !bar.current) {
      setPosition(null);
      return;
    }
    const { width, height } = bar.current.getBoundingClientRect();
    const placed = placeFloating(
      snapshot.rect,
      { width, height },
      { width: window.innerWidth, height: window.innerHeight },
      isCoarsePointer() ? "below" : "above",
    );
    setPosition({ left: placed.left, top: placed.top });
  }, [snapshot]);

  const available = snapshot ? lookupAvailability(snapshot.text) : null;
  const cardLanguage = request ? (override ?? detectLanguage(request.text, language)) : "en";
  const phone = window.innerWidth < PHONE_WIDTH;
  const cardStyle: CSSProperties | undefined =
    request && !phone
      ? placeFloating(
          request.rect,
          { width: Math.min(CARD_SIZE.width, window.innerWidth - 16), height: CARD_SIZE.height },
          { width: window.innerWidth, height: window.innerHeight },
          "below",
        )
      : undefined;

  return (
    <>
      {snapshot && available && (
        <div
          className="pt-selection-bar"
          role="toolbar"
          aria-label={lookupStrings.barLabel}
          ref={bar}
          style={position ?? { visibility: "hidden" }}
          onPointerDown={(event) => event.preventDefault()}
          data-lookup-ui
        >
          <button
            disabled={!available.define}
            onClick={() => open("define")}
            aria-label={lookupStrings.defineLabel}
          >
            {lookupStrings.define}
          </button>
          <button
            disabled={!available.explain}
            onClick={() => open("explain")}
            aria-label={lookupStrings.explainLabel}
          >
            {lookupStrings.explain}
          </button>
          <button onClick={copy} aria-label={lookupStrings.copyLabel}>
            {lookupStrings.copy}
          </button>
        </div>
      )}
      {request && (
        <LookupCard
          kind={request.kind}
          text={request.text}
          language={cardLanguage}
          onLanguage={setOverride}
          onClose={closeCard}
          style={cardStyle}
        />
      )}
    </>
  );
}
