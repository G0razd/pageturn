import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { searchUnits, type SearchHit } from "../search/search.ts";

const DEBOUNCE_MS = 250;
const MIN_QUERY = 2;

export function SearchPanel({
  count,
  textOf,
  unitLabel,
  query,
  onQuery,
  onSelect,
}: {
  count: number;
  textOf(unit: number): string | Promise<string>;
  unitLabel(unit: number): string;
  query: string;
  onQuery(query: string): void;
  onSelect(hit: SearchHit): void;
}) {
  const t = useT();
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), []);

  useEffect(() => {
    if (query.trim().length < MIN_QUERY) {
      setHits(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      void searchUnits(count, textOf, query).then((result) => {
        if (cancelled) return;
        setHits(result);
        setSearching(false);
      });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [count, textOf, query]);

  return (
    <div className="pt-search">
      <label className="pt-search-field">
        <span className="pt-visually-hidden">{t("search.label")}</span>
        <input
          ref={input}
          type="search"
          placeholder={t("search.placeholder")}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
        />
      </label>
      <p className="pt-muted pt-search-status" aria-live="polite">
        {searching
          ? t("search.searching")
          : hits === null
            ? t("search.hint")
            : hits.length === 0
              ? t("search.none")
              : t(hits.length >= 300 ? "search.matchesMore" : "search.matches", { count: hits.length })}
      </p>
      {hits && hits.length > 0 && (
        <ol className={`pt-hits${searching ? " stale" : ""}`}>
          {hits.map((hit, index) => (
            <li key={`${hit.unit}-${hit.start}`} style={{ animationDelay: `${Math.min(index, 12) * 18}ms` }}>
              <button className="pt-hit" onClick={() => onSelect(hit)}>
                <span className="pt-hit-where">{unitLabel(hit.unit)}</span>
                <span className="pt-hit-text">
                  {hit.before}
                  <mark>{hit.match}</mark>
                  {hit.after}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
