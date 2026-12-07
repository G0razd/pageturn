import { useRef, useState, type DragEvent } from "react";
import { ACCEPTED_EXTENSIONS } from "../book/open.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { LanguageSwitcher } from "../i18n/LanguageSwitcher.tsx";
import "../remote/remote.css";
import { Icon } from "../ui/Icon.tsx";
import { SiteFooter } from "../ui/SiteFooter.tsx";
import "./library.css";
import { ContinueShelf } from "./ContinueShelf.tsx";
import { LibraryShelf } from "./LibraryShelf.tsx";
import { LIBRARY_HASH } from "./shelf.ts";
import type { LibraryEntry } from "./store.ts";

const FEATURES = ["realBook", "web", "images", "search", "chapters", "private"] as const;

const FAQ = ["open", "phone", "upload", "formats", "free"] as const;

const finePointer = () => {
  try {
    return window.matchMedia("(pointer: fine)").matches;
  } catch {
    return true;
  }
};

export function Library({
  view,
  books,
  loaded,
  busy,
  error,
  installable,
  onOpenFile,
  onOpenUrl,
  onOpenEntry,
  onRemove,
  onSample,
  onInstall,
}: {
  view: "home" | "library";
  books: LibraryEntry[];
  loaded: boolean;
  busy: string | null;
  error: string | null;
  installable: boolean;
  onOpenFile(file: File): void;
  onOpenUrl(url: string): void;
  onOpenEntry(entry: LibraryEntry): void;
  onRemove(entry: LibraryEntry): void;
  onSample(): void;
  onInstall(): void;
}) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [link, setLink] = useState("");

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onOpenFile(file);
  };

  return (
    <div
      className={`pt-library${dragging ? " dragging" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <header className="pt-brandbar">
        <a className="pt-brand" href="#/">
          <img src="/icon.svg" alt="" width={28} height={28} />
          Pageturn
        </a>
        <nav>
          {view === "library" ? (
            <a className="pt-link-button" href="#/">
              <Icon name="back" /> {t("nav.home")}
            </a>
          ) : (
            <a className="pt-link-button" href={LIBRARY_HASH}>
              <Icon name="book" /> {t("nav.library")}
            </a>
          )}
          {installable && (
            <button className="pt-link-button" onClick={onInstall}>
              <Icon name="install" /> {t("nav.install")}
            </button>
          )}
          <LanguageSwitcher />
          <a
            className="pt-link-button"
            href="https://github.com/G0razd/pageturn"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </nav>
      </header>

      {view === "home" && (
        <>
          <section className="pt-hero">
            <div className="pt-hero-copy">
              <p className="pt-eyebrow">{t("home.eyebrow")}</p>
              <h1>
                {t("home.titleStart")}
                <em>MOBI</em>
                {t("home.titleEnd")}
              </h1>
              <p className="pt-lead">{t("home.lead")}</p>
              <div className="pt-hero-actions">
                <button className="pt-button" onClick={() => input.current?.click()} disabled={busy !== null}>
                  <Icon name="upload" /> {t("home.openBook")}
                </button>
                <button className="pt-button secondary" onClick={onSample} disabled={busy !== null}>
                  {t("home.sample")}
                </button>
              </div>
              <form
                className="pt-open-link"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (link.trim()) onOpenUrl(link.trim());
                }}
              >
                <input
                  type="url"
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                  placeholder={t("home.linkPlaceholder")}
                  aria-label={t("home.linkPlaceholder")}
                  disabled={busy !== null}
                />
                <button
                  className="pt-button secondary"
                  type="submit"
                  disabled={busy !== null || !link.trim()}
                >
                  {t("home.linkOpen")}
                </button>
              </form>
              <p className="pt-muted pt-formats">
                {t("home.formats", { formats: ACCEPTED_EXTENSIONS.join(" · ") })}
              </p>
              {busy && (
                <p className="pt-status" role="status">
                  <span className="pt-spinner" aria-hidden="true" /> {busy}
                </p>
              )}
              {error && (
                <p className="pt-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <div className="pt-hero-art" aria-hidden="true">
              <div className="pt-art-book">
                <div className="pt-art-page left">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className="pt-art-page right">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className="pt-art-flip" />
              </div>
            </div>
          </section>

          <ContinueShelf
            books={books}
            loaded={loaded}
            busy={busy !== null}
            onBrowse={() => input.current?.click()}
            onOpenEntry={onOpenEntry}
          />
        </>
      )}

      {view === "library" ? (
        <LibraryShelf
          books={books}
          loaded={loaded}
          busy={busy !== null}
          onBrowse={() => input.current?.click()}
          onOpenEntry={onOpenEntry}
          onRemove={onRemove}
        />
      ) : null}

      {view === "home" && (
        <>
          <section className="pt-features" aria-labelledby="features-title">
            <h2 id="features-title">{t("home.featuresTitle")}</h2>
            <ul>
              {FEATURES.map((feature) => (
                <li key={feature}>
                  <h3>{t(`feature.${feature}.title`)}</h3>
                  <p>{t(`feature.${feature}.text`)}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="pt-faq" aria-labelledby="faq-title">
            <h2 id="faq-title">{t("home.faqTitle")}</h2>
            {FAQ.map((item) => (
              <details key={item}>
                <summary>{t(`faq.${item}.q`)}</summary>
                <p>{t(`faq.${item}.a`)}</p>
              </details>
            ))}
          </section>

          <footer className="pt-footer">
            <p>
              {t("credits.start")}
              <a href="https://github.com/johnfactotum/foliate-js" target="_blank" rel="noreferrer">
                foliate-js
              </a>
              {t("credits.end")}
            </p>
          </footer>
        </>
      )}

      <SiteFooter />

      <input
        ref={input}
        type="file"
        hidden
        accept={
          finePointer()
            ? [
                ...ACCEPTED_EXTENSIONS,
                "application/x-mobipocket-ebook",
                "application/epub+zip",
                "application/pdf",
                "image/vnd.djvu",
              ].join(",")
            : undefined
        }
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onOpenFile(file);
          event.target.value = "";
        }}
      />

      <div className="pt-drop-overlay" aria-hidden="true">
        <p>{t("home.dropToOpen")}</p>
      </div>
    </div>
  );
}
