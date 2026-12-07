import { useEffect, useState } from "react";
import { useLocale, useT } from "../i18n/I18nProvider.tsx";
import { BookCover } from "../library/BookCover.tsx";
import "./catalog.css";
import { freeBooksFor, loadCatalogHidden, saveCatalogHidden } from "./freeBooks.ts";

export function FreeShelf({ onOpen }: { onOpen(url: string): void }) {
  const t = useT();
  const { locale } = useLocale();
  const [hidden, setHidden] = useState(loadCatalogHidden);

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

  const { language, books } = freeBooksFor(locale);

  return (
    <section className="pt-bookshelf pt-free-shelf" aria-labelledby="free-title">
      <div className="pt-shelf-head">
        <h2 id="free-title">{t(language === locale ? "catalog.title" : "catalog.titleEnglish")}</h2>
        <button className="pt-free-toggle" onClick={() => setHidden(true)} aria-expanded={true}>
          {t("catalog.hide")}
        </button>
      </div>
      <p className="pt-muted pt-free-note">{t("catalog.note")}</p>
      <ul className="pt-book-grid pt-free-grid" lang={language}>
        {books.map((book, index) => (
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
    </section>
  );
}
