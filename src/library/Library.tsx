import { useRef, useState, type DragEvent } from "react";
import { ACCEPTED_EXTENSIONS } from "../book/open.ts";
import { formatSize } from "../remote/progress.ts";
import "../remote/remote.css";
import { Icon } from "../ui/Icon.tsx";
import type { LibraryEntry } from "./store.ts";

const FEATURES = [
  {
    title: "A real book",
    text: "Animated page turns with paper shadows, two-page spreads on wide screens, one page on phones.",
  },
  {
    title: "Website-like view",
    text: "Switch to one continuous, uninterrupted column and just scroll — like reading a long article.",
  },
  {
    title: "Images included",
    text: "Illustrations, covers and figures from MOBI, AZW3 and EPUB files are shown where the author put them.",
  },
  {
    title: "Full-text search",
    text: "Search the whole book instantly, ignoring case and accents, and jump straight to the match.",
  },
  {
    title: "Chapters & links",
    text: "Table of contents, footnotes and cross-references all work, in both views.",
  },
  {
    title: "Private & offline",
    text: "Books never leave your device. Install it as an app and read without a connection.",
  },
];

const FAQ = [
  {
    q: "How do I open a MOBI file online?",
    a: "Drop the .mobi, .epub, .azw3, .pdf or .djvu file on this page or press “Open a book”. It opens instantly in your browser — nothing is uploaded.",
  },
  {
    q: "Does it work on my phone?",
    a: "Yes. On a phone you get one page at a time with swipe page turns, or the continuous scroll view. Add it to your home screen to use it like an app.",
  },
  {
    q: "Is my book uploaded anywhere?",
    a: "No. Pageturn runs entirely in your browser. Books you open are kept only in this browser’s storage so you can continue where you left off.",
  },
  {
    q: "Which formats are supported?",
    a: "MOBI, AZW3 (KF8), AZW and PRC Kindle books without DRM, EPUB, PDF and DjVu. FB2 is coming next.",
  },
  {
    q: "Is it free?",
    a: "Yes, completely free and open source.",
  },
];

const finePointer = () => {
  try {
    return window.matchMedia("(pointer: fine)").matches;
  } catch {
    return true;
  }
};

export function Library({
  books,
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
  books: LibraryEntry[];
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
          {installable && (
            <button className="pt-link-button" onClick={onInstall}>
              <Icon name="install" /> Install app
            </button>
          )}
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

      <section className="pt-hero">
        <div className="pt-hero-copy">
          <p className="pt-eyebrow">Free online e-book reader</p>
          <h1>
            Read <em>MOBI</em>, EPUB, PDF and DjVu books like a real book.
          </h1>
          <p className="pt-lead">
            Open a Kindle, PDF or DjVu file and turn its pages with a fully animated flip — or read it as one
            continuous web page. Pictures, chapters, links and full-text search included. Nothing is uploaded.
          </p>
          <div className="pt-hero-actions">
            <button className="pt-button" onClick={() => input.current?.click()} disabled={busy !== null}>
              <Icon name="upload" /> Open a book
            </button>
            <button className="pt-button secondary" onClick={onSample} disabled={busy !== null}>
              Try Alice in Wonderland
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
              placeholder="Paste a link to an e-book"
              aria-label="Paste a link to an e-book"
              disabled={busy !== null}
            />
            <button className="pt-button secondary" type="submit" disabled={busy !== null || !link.trim()}>
              Open
            </button>
          </form>
          <p className="pt-muted pt-formats">{ACCEPTED_EXTENSIONS.join(" · ")} — or drop a file anywhere</p>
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

      {books.length > 0 && (
        <section className="pt-shelf" aria-labelledby="shelf-title">
          <h2 id="shelf-title">Continue reading</h2>
          <ul className="pt-shelf-grid">
            {books.map((entry, index) => (
              <li key={entry.id} style={{ animationDelay: `${Math.min(index, 10) * 40}ms` }}>
                <button className="pt-shelf-book" onClick={() => onOpenEntry(entry)}>
                  <span className="pt-shelf-cover">
                    {entry.cover ? (
                      <img src={entry.cover} alt="" />
                    ) : (
                      <span className="pt-shelf-fallback">{entry.title}</span>
                    )}
                    <span className="pt-shelf-format">{entry.format.toUpperCase()}</span>
                  </span>
                  <span className="pt-shelf-title">{entry.title}</span>
                  <span className="pt-shelf-meta">
                    {entry.author || formatSize(entry.size)}
                    {entry.fraction ? ` · ${Math.round(entry.fraction * 100)}%` : ""}
                  </span>
                  <span
                    className="pt-shelf-progress"
                    style={{ transform: `scaleX(${entry.fraction ?? 0})` }}
                  />
                </button>
                <button
                  className="pt-shelf-remove"
                  onClick={() => onRemove(entry)}
                  aria-label={`Remove ${entry.title}`}
                >
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="pt-features" aria-labelledby="features-title">
        <h2 id="features-title">Everything an e-book needs</h2>
        <ul>
          {FEATURES.map((feature) => (
            <li key={feature.title}>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="pt-faq" aria-labelledby="faq-title">
        <h2 id="faq-title">Questions</h2>
        {FAQ.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>

      <footer className="pt-footer">
        <p>
          Pageturn is free and open source (MIT). MOBI parsing by{" "}
          <a href="https://github.com/johnfactotum/foliate-js" target="_blank" rel="noreferrer">
            foliate-js
          </a>
          , PDF by pdf.js, DjVu by DjVu.js (GPL-2.0+), page turns by StPageFlip.
        </p>
      </footer>

      <div className="pt-drop-overlay" aria-hidden="true">
        <p>Drop to open</p>
      </div>
    </div>
  );
}
