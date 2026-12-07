import { useT } from "../i18n/I18nProvider.tsx";
import { formatPercent } from "../i18n/translate.ts";
import { BookCover } from "./BookCover.tsx";
import { bookCountLabel, continueReading, LIBRARY_HASH, progressPercent } from "./shelf.ts";
import { describeBook, EmptyShelf, ProgressBar } from "./Shelf.tsx";
import type { LibraryEntry } from "./store.ts";

const CONTINUE_LIMIT = 3;

export function ContinueShelf({
  books,
  loaded,
  seeAll = true,
  onBrowse,
  onOpenEntry,
}: {
  books: LibraryEntry[];
  loaded: boolean;
  seeAll?: boolean;
  onBrowse(): void;
  onOpenEntry(entry: LibraryEntry): void;
}) {
  const t = useT();
  if (!loaded) return null;

  if (books.length === 0) {
    return (
      <section className="pt-bookshelf" aria-labelledby="continue-title">
        <h2 id="continue-title">{t("shelf.yourLibrary")}</h2>
        <EmptyShelf onBrowse={onBrowse} />
      </section>
    );
  }

  const continuing = continueReading(books, CONTINUE_LIMIT);
  if (!seeAll && continuing.length === 0) return null;

  return (
    <section className="pt-bookshelf" aria-labelledby="continue-title">
      <div className="pt-shelf-head">
        <h2 id="continue-title">{continuing.length > 0 ? t("shelf.continue") : t("shelf.yourLibrary")}</h2>
        {seeAll && (
          <a className="pt-see-all" href={LIBRARY_HASH}>
            {t("shelf.seeAll", { books: bookCountLabel(books.length) })}
          </a>
        )}
      </div>
      {continuing.length > 0 && (
        <ul className="pt-continue-list" aria-labelledby="continue-title">
          {continuing.map((entry, index) => (
            <li key={entry.id} style={{ animationDelay: `${index * 60}ms` }}>
              <button
                className="pt-continue-card"
                onClick={() => onOpenEntry(entry)}
                aria-label={describeBook(entry)}
              >
                <BookCover entry={entry} />
                <span className="pt-continue-info">
                  <span className="pt-book-title">{entry.title}</span>
                  {entry.author && <span className="pt-book-author">{entry.author}</span>}
                  <ProgressBar entry={entry} />
                  <span className="pt-book-meta">
                    {progressPercent(entry) > 0
                      ? t("shelf.percentRead", { percent: formatPercent(progressPercent(entry) / 100) })
                      : t("shelf.notStarted")}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
