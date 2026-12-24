import { useEffect, useState } from "react";
import { useLocale, useT } from "../i18n/I18nProvider.tsx";
import type { Locale } from "../i18n/locales.ts";
import { BookCover } from "../library/BookCover.tsx";
import "./catalog.css";
import {
  booksIn,
  CATALOG_LANGUAGES,
  freeBooksFor,
  loadCatalogHidden,
  saveCatalogHidden,
} from "./freeBooks.ts";
import { LanguageChips, languageName } from "./LanguageChips.tsx";
import {
  addLanguage,
  choiceToSave,
  loadLanguages,
  removeLanguage,
  saveLanguages,
  shelfTitleKey,
  shownLanguages,
} from "./shelfLanguages.ts";

export function FreeShelf({ onOpen }: { onOpen(url: string): void }) {
  const t = useT();
  const { locale } = useLocale();
  const [hidden, setHidden] = useState(loadCatalogHidden);
  const [saved, setSaved] = useState<readonly Locale[] | null>(() => loadLanguages(CATALOG_LANGUAGES));

  useEffect(() => saveCatalogHidden(hidden), [hidden]);

  if (hidden) {
    return (
      <section className="pt-bookshelf pt-free-shelf collapsed">
        <button className="pt-free-toggle" onClick={() => setHidden(false)} aria-expanded={false}>
          {t("catalog.show")}
        </button>
      </section>
    );
  }

  const fallback = freeBooksFor(locale).language;
  const shown = shownLanguages(saved, locale, fallback);
  const choose = (next: readonly Locale[]) => {
    const choice = choiceToSave(next, fallback);
    setSaved(choice);
    saveLanguages(choice);
  };

  return (
    <section className="pt-bookshelf pt-free-shelf" aria-labelledby="free-title">
      <div className="pt-shelf-head">
        <h2 id="free-title">{t(shelfTitleKey(shown, locale))}</h2>
        <button className="pt-free-toggle" onClick={() => setHidden(true)} aria-expanded={true}>
          {t("catalog.hide")}
        </button>
      </div>
      <p className="pt-muted pt-free-note">{t("catalog.note")}</p>
      <LanguageChips
        shown={shown}
        onAdd={(code) => choose(addLanguage(shown, code))}
        onRemove={(code) => choose(removeLanguage(shown, code))}
      />
      {shown.map((code) => (
        <div className="pt-free-group" key={code}>
          {shown.length > 1 && <h3 lang={code}>{languageName(code)}</h3>}
          <ul className="pt-book-grid pt-free-grid" lang={code}>
            {booksIn(code).map((book, index) => (
              <li key={book.id} style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}>
                <button
                  className="pt-book"
                  onClick={() => onOpen(book.url)}
                  aria-label={t("shelf.openBy", { title: book.title, author: book.author })}
                >
                  <span className="pt-book-cover">
                    <BookCover entry={{ title: book.title, author: book.author, cover: book.cover }} />
                  </span>
                  <span className="pt-book-info">
                    <span className="pt-book-title">{book.title}</span>
                    <span className="pt-book-author">{book.author}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
