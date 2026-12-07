import { useEffect, useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { formatPercent } from "../i18n/translate.ts";
import type { MessageKey } from "../i18n/messages/en.ts";
import { formatSize } from "../remote/progress.ts";
import { Icon } from "../ui/Icon.tsx";
import { BookCover } from "./BookCover.tsx";
import {
  bookCountLabel,
  filterBooks,
  filterByFormat,
  formatCounts,
  LAYOUTS,
  loadPreferences,
  progressPercent,
  savePreferences,
  sortBooks,
  SORT_KEYS,
  type Layout,
  type SortKey,
} from "./shelf.ts";
import { describeBook, EmptyShelf, ProgressBar, Skeletons } from "./Shelf.tsx";
import type { LibraryEntry } from "./store.ts";

const SORT_LABELS: Record<SortKey, MessageKey> = {
  recent: "sort.recent",
  title: "sort.title",
  author: "sort.author",
  progress: "sort.progress",
};

const LAYOUT_LABELS: Record<Layout, MessageKey> = { grid: "layout.grid", list: "layout.list" };

export function LibraryShelf({
  books,
  loaded,
  busy,
  onBrowse,
  onOpenEntry,
  onRemove,
}: {
  books: LibraryEntry[];
  loaded: boolean;
  busy: boolean;
  onBrowse(): void;
  onOpenEntry(entry: LibraryEntry): void;
  onRemove(entry: LibraryEntry): void;
}) {
  const t = useT();
  const [preferences, setPreferences] = useState(loadPreferences);
  const [query, setQuery] = useState("");
  const [chosenFormat, setChosenFormat] = useState<LibraryEntry["format"] | null>(null);
  const { sort, layout } = preferences;

  useEffect(() => savePreferences(preferences), [preferences]);

  const formats = formatCounts(books);
  const format = formats.some((item) => item.format === chosenFormat) ? chosenFormat : null;
  const visible = sortBooks(filterByFormat(filterBooks(books, query), format), sort);

  return (
    <section className="pt-bookshelf pt-library-view" aria-labelledby="shelf-title">
      <div className="pt-shelf-head">
        <h2 id="shelf-title">{t("shelf.yourLibrary")}</h2>
        {loaded && books.length > 0 && (
          <span className="pt-muted" role="status">
            {visible.length === books.length
              ? bookCountLabel(books.length)
              : t("shelf.filteredCount", { shown: visible.length, count: books.length })}
          </span>
        )}
      </div>

      {loaded && books.length === 0 ? (
        <EmptyShelf busy={busy} onBrowse={onBrowse} />
      ) : (
        <>
          <div className="pt-shelf-tools">
            <input
              className="pt-shelf-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("shelf.searchPlaceholder")}
              aria-label={t("shelf.searchLabel")}
            />
            <label className="pt-shelf-sort">
              <span>{t("shelf.sort")}</span>
              <select
                value={sort}
                onChange={(event) => setPreferences({ ...preferences, sort: event.target.value as SortKey })}
              >
                {SORT_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {t(SORT_LABELS[key])}
                  </option>
                ))}
              </select>
            </label>
            <div className="pt-shelf-layout" role="group" aria-label={t("shelf.layout")}>
              {LAYOUTS.map((choice) => (
                <button
                  key={choice}
                  aria-pressed={layout === choice}
                  onClick={() => setPreferences({ ...preferences, layout: choice })}
                >
                  {t(LAYOUT_LABELS[choice])}
                </button>
              ))}
            </div>
          </div>

          {formats.length > 1 && (
            <div className="pt-shelf-chips" role="group" aria-label={t("shelf.filterFormat")}>
              <button aria-pressed={format === null} onClick={() => setChosenFormat(null)}>
                {t("shelf.all")}
              </button>
              {formats.map((item) => (
                <button
                  key={item.format}
                  aria-pressed={format === item.format}
                  onClick={() => setChosenFormat(item.format)}
                >
                  {item.format.toUpperCase()} <span>{item.count}</span>
                </button>
              ))}
            </div>
          )}

          {!loaded ? (
            <Skeletons />
          ) : visible.length === 0 ? (
            <p className="pt-muted pt-shelf-none">{t("shelf.noMatch")}</p>
          ) : (
            <ul className={`pt-book-grid${layout === "list" ? " list" : " shelf"}`}>
              {visible.map((entry, index) => (
                <li key={entry.id} style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}>
                  <button
                    className="pt-book"
                    onClick={() => onOpenEntry(entry)}
                    aria-label={describeBook(entry)}
                  >
                    <span className="pt-book-cover">
                      <BookCover entry={entry} />
                      <span className="pt-book-format">{entry.format.toUpperCase()}</span>
                    </span>
                    <span className="pt-book-info">
                      <span className="pt-book-title">{entry.title}</span>
                      <span className="pt-book-author">{entry.author || formatSize(entry.size)}</span>
                      <ProgressBar entry={entry} />
                      <span className="pt-book-meta">
                        {progressPercent(entry) > 0
                          ? formatPercent(progressPercent(entry) / 100)
                          : t("shelf.notStarted")}
                      </span>
                    </span>
                  </button>
                  <button
                    className="pt-book-remove"
                    onClick={() => onRemove(entry)}
                    aria-label={t("shelf.remove", { title: entry.title })}
                  >
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
