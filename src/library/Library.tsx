import { useMemo, useRef, useState, type DragEvent } from "react";
import { shownBook } from "../book/displayTitle.ts";
import { ACCEPTED_EXTENSIONS } from "../book/open.ts";
import { FreeShelf } from "../catalog/FreeShelf.tsx";
import { CONVERT_HASH } from "../convert/route.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { LanguageSwitcher } from "../i18n/LanguageSwitcher.tsx";
import { useSettings } from "../reader/settings.ts";
import "../remote/remote.css";
import { Icon } from "../ui/Icon.tsx";
import { SiteFooter } from "../ui/SiteFooter.tsx";
import { appShell, BRING_HASH } from "../shell.ts";
import "./library.css";
import { ContinueShelf } from "./ContinueShelf.tsx";
import { HeroBook, type SampleOpen } from "./HeroBook.tsx";
import { LibraryShelf } from "./LibraryShelf.tsx";
import { RemovedNotice } from "./RemovedNotice.tsx";
import { SafariNotice } from "./SafariNotice.tsx";
import type { SyncParts } from "../sync/useSync.ts";
import { LIBRARY_HASH } from "./shelf.ts";
import { HOME_HASH } from "./start.ts";
import type { LibraryEntry } from "./store.ts";

const FEATURES = ["realBook", "web", "images", "search", "chapters", "private"] as const;

const FAQ = ["open", "phone", "upload", "formats", "free"] as const;

const LANDING = !import.meta.env.APP_ONLY;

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
  sync,
  error,
  installable,
  onOpenFile,
  onOpenUrl,
  onOpenFree,
  onOpenEntry,
  removed,
  onRemove,
  onRestore,
  onHoldRemoved,
  onSample,
  onInstall,
}: {
  view: "home" | "library";
  books: LibraryEntry[];
  loaded: boolean;
  sync?: SyncParts | null;
  error: string | null;
  installable: boolean;
  onOpenFile(file: File): void;
  onOpenUrl(url: string): void;
  onOpenFree(url: string): void;
  onOpenEntry(entry: LibraryEntry): void;
  removed: LibraryEntry[];
  onRemove(entry: LibraryEntry): void;
  onRestore(entry: LibraryEntry): void;
  onHoldRemoved(id: string, held: boolean): void;
  onSample(sample?: SampleOpen): void;
  onInstall(): void;
}) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [link, setLink] = useState("");
  const [{ cleanTitles }] = useSettings();
  const shelf = useMemo(() => books.map((entry) => shownBook(entry, cleanTitles)), [books, cleanTitles]);

  const shell = appShell();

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
          {shell ? (
            shelf.length > 0 && (
              <a className="pt-link-button" href={BRING_HASH}>
                <Icon name="install" /> <span className="pt-nav-label">{t("bring.button")}</span>
              </a>
            )
          ) : view === "library" ? (
            <a className="pt-link-button" href={HOME_HASH}>
              <Icon name="info" /> <span className="pt-nav-label">{t("nav.about")}</span>
            </a>
          ) : (
            <a className="pt-link-button" href={LIBRARY_HASH}>
              <Icon name="book" /> <span className="pt-nav-label">{t("nav.library")}</span>
            </a>
          )}
          {!shell && (
            <a className="pt-link-button" href={CONVERT_HASH}>
              <Icon name="convert" /> <span className="pt-nav-label">{t("nav.convert")}</span>
            </a>
          )}
          {installable && (
            <button className="pt-link-button" onClick={onInstall}>
              <Icon name="install" /> <span className="pt-nav-label">{t("nav.install")}</span>
            </button>
          )}
          <LanguageSwitcher />
        </nav>
      </header>

      {LANDING && view === "home" && (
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
                <button className="pt-button" onClick={() => input.current?.click()}>
                  <Icon name="upload" /> {t("home.openBook")}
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
                />
                <button className="pt-button secondary" type="submit" disabled={!link.trim()}>
                  {t("home.linkOpen")}
                </button>
              </form>
              <p className="pt-muted pt-formats">{t("home.formats", { formats: t("home.formatGroups") })}</p>
              <details className="pt-all-formats">
                <summary>{t("home.allFormats")}</summary>
                <p>{ACCEPTED_EXTENSIONS.join(" · ")}</p>
              </details>
              {error && (
                <p className="pt-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <HeroBook onOpen={onSample} />
          </section>

          <ContinueShelf
            books={shelf}
            loaded={loaded}
            onBrowse={() => input.current?.click()}
            onOpenEntry={onOpenEntry}
          />
        </>
      )}

      {view === "library" && (
        <>
          {error && (
            <p className="pt-error pt-library-error" role="alert">
              {error}
            </p>
          )}
          {loaded && books.length > 0 && <SafariNotice />}
          {sync && <sync.SyncNote client={sync.client} />}
          {loaded && books.length > 0 && (
            <ContinueShelf
              books={shelf}
              loaded={loaded}
              seeAll={false}
              onBrowse={() => input.current?.click()}
              onOpenEntry={onOpenEntry}
            />
          )}
          <LibraryShelf
            books={shelf}
            loaded={loaded}
            onBrowse={() => input.current?.click()}
            onOpenEntry={onOpenEntry}
            onRemove={onRemove}
          />
          {sync && <sync.ElsewhereShelf client={sync.client} onBrowse={() => input.current?.click()} />}
          <FreeShelf onOpen={onOpenFree} />
        </>
      )}

      {LANDING && view === "home" && (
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

      <RemovedNotice removed={removed} onRestore={onRestore} onHold={onHoldRemoved} />

      <input
        ref={input}
        type="file"
        hidden
        accept={
          finePointer()
            ? [
                ...ACCEPTED_EXTENSIONS,
                ...(shell?.bookFiles ?? []),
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
