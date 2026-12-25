import { useCallback, useEffect, useRef, useState } from "react";
import { openBook } from "./book/open.ts";
import { Converter } from "./convert/Converter.tsx";
import { parseConvertRoute } from "./convert/route.ts";
import { useDocumentLocale } from "./i18n/I18nProvider.tsx";
import { t } from "./i18n/translate.ts";
import type { Book, Location } from "./book/types.ts";
import { SAMPLE } from "./library/hero.ts";
import { Library } from "./library/Library.tsx";
import { isDeepLink, isReturning, rememberReturning, splashRemaining, startView } from "./library/start.ts";
import {
  entryId,
  getEntry,
  listBooks,
  loadFile,
  saveBook,
  saveProgress,
  type LibraryEntry,
} from "./library/store.ts";
import { startPlace } from "./library/startPlace.ts";
import { thumbnail } from "./library/thumbnail.ts";
import { useRemovedBooks } from "./library/useRemovedBooks.ts";
import { BUILT_IN_PLUGINS } from "./plugins/builtIn.ts";
import { onLaunchFiles } from "./pwa.ts";
import { EmbedStatus } from "./remote/EmbedStatus.tsx";
import { fetchBook } from "./remote/fetchBook.ts";
import { describeProgress } from "./remote/progress.ts";
import { placeOfferPlugin, type OfferedPlace } from "./reader/PlaceOffer.tsx";
import { Reader } from "./reader/Reader.tsx";
import { OpeningScreen } from "./ui/OpeningScreen.tsx";
import { Splash } from "./ui/Splash.tsx";
import { parseLaunchParams } from "./share/links.ts";

interface Reading {
  id: string;
  book: Book;
  initial: Location;
  file: Blob;
  sourceUrl?: string;
  offer?: OfferedPlace;
}

interface OpenOptions {
  sourceUrl?: string;
  at?: Location | null;
  embed?: boolean;
}

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}

const readRoute = () => /^#\/read\/(.+)$/.exec(window.location.hash)?.[1] ?? null;

const readConvert = () => parseConvertRoute(window.location.hash);

const downloadProxy = (url: string) => `/api/fetch?url=${encodeURIComponent(url)}`;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const launch = parseLaunchParams(window.location.search, window.location.hash);
const embedded = launch?.embed === true;

const reducedMotion = () => {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

const splashDelay = splashRemaining(
  performance.now(),
  reducedMotion(),
  isDeepLink(window.location.hash, window.location.search),
);

const unsaved = new Map<string, { file: Blob; name: string; sourceUrl?: string }>();

export function App() {
  useDocumentLocale();
  const [route, setRoute] = useState(readRoute);
  const [hash, setHash] = useState(() => window.location.hash);
  const [splashDone, setSplashDone] = useState(splashDelay === 0);
  const [convert, setConvert] = useState(readConvert);
  const [books, setBooks] = useState<LibraryEntry[]>([]);
  const [libraryLoaded, setLibraryLoaded] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [busy, setBusy] = useState<string | null>(() => (launch && !embedded ? t("app.downloading") : null));
  const [downloaded, setDownloaded] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [install, setInstall] = useState<InstallPrompt | null>(null);

  const refresh = useCallback(() => {
    listBooks()
      .then(setBooks, () => setBooks([]))
      .finally(() => setLibraryLoaded(true));
  }, []);

  useEffect(() => {
    const onHash = () => {
      setRoute(readRoute());
      setHash(window.location.hash);
      setConvert(readConvert());
    };
    window.addEventListener("hashchange", onHash);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    if (!embedded) window.addEventListener("beforeinstallprompt", onPrompt);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  const { removed, remove, bringBack, hold } = useRemovedBooks(refresh);

  useEffect(refresh, [refresh]);

  useEffect(() => {
    if (splashDone) return;
    const timer = window.setTimeout(() => setSplashDone(true), splashDelay);
    return () => window.clearTimeout(timer);
  }, [splashDone]);

  const openFile = useCallback(async (file: Blob, name: string, options: OpenOptions = {}) => {
    setBusy(t("app.opening", { name }));
    setDownloaded(null);
    setError(null);
    let id = entryId(name, file.size);
    if (!options.embed) bringBack((entry) => entry.id === id);
    try {
      const book = await openBook(file, name);
      let saved: LibraryEntry | undefined;
      if (options.embed) {
        setReading({
          id,
          book,
          file,
          initial: startPlace(undefined, options.at).start,
          sourceUrl: options.sourceUrl,
        });
        return;
      }
      try {
        const entry = await saveBook(file, name, book, await thumbnail(book), options.sourceUrl);
        id = entry.id;
        saved = entry;
        rememberReturning();
      } catch {
        unsaved.set(id, { file, name, sourceUrl: options.sourceUrl });
      }
      const { start, other } = startPlace(saved, options.at);
      setReading({
        id,
        book,
        file,
        initial: start,
        offer: other && { other, from: options.sourceUrl ? "link" : "preview" },
        sourceUrl: options.sourceUrl ?? unsaved.get(id)?.sourceUrl,
      });
      setRoute(id);
      window.location.hash = `#/read/${id}`;
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(null);
    }
  }, []);

  const openRemote = useCallback(
    async (url: string, at?: Location | null, embed?: boolean) => {
      setBusy(t("app.downloading"));
      setError(null);
      if (!embed) bringBack((entry) => entry.sourceUrl === url);
      try {
        const { blob, name } = await fetchBook(
          url,
          (loaded, total) => {
            setBusy(describeProgress(loaded, total));
            setDownloaded(total ? Math.min(1, loaded / total) : null);
          },
          downloadProxy,
        );
        await openFile(blob, name, { sourceUrl: url, at, embed });
        if (!embed && window.location.search)
          window.history.replaceState(null, "", `${window.location.pathname}${window.location.hash}`);
      } catch (failure) {
        setBusy(null);
        setError(message(failure));
      }
    },
    [openFile, bringBack],
  );

  const launched = useRef(false);
  useEffect(() => {
    if (!launch || launched.current) return;
    launched.current = true;
    void openRemote(launch.url, launch.at, launch.embed);
  }, [openRemote]);

  useEffect(() => onLaunchFiles((file) => void openFile(file, file.name)), [openFile]);

  useEffect(() => {
    if (embedded) return;
    if (!route) {
      if (reading) {
        reading.book.destroy();
        setReading(null);
        refresh();
      }
      return;
    }
    if (reading?.id === route) return;
    let cancelled = false;
    setError(null);
    void (async () => {
      try {
        const entry = await getEntry(route).catch(() => undefined);
        const stored = (await loadFile(route).catch(() => undefined)) ?? unsaved.get(route)?.file;
        if (!stored) throw new Error(t("app.bookMissing"));
        const book = await openBook(stored, entry?.name ?? unsaved.get(route)?.name ?? "book");
        if (cancelled) return book.destroy();
        setReading({
          id: route,
          book,
          file: stored,
          initial: entry?.location ?? { unit: 0, progress: 0 },
          sourceUrl: entry?.sourceUrl ?? unsaved.get(route)?.sourceUrl,
        });
      } catch (failure) {
        if (cancelled) return;
        setError(message(failure));
        window.location.hash = "#/";
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [route, reading, refresh]);

  if (embedded) {
    if (!reading) return <EmbedStatus busy={busy} error={error} />;
    return (
      <Reader
        book={reading.book}
        initial={reading.initial}
        onProgress={() => undefined}
        source={reading.sourceUrl ? { url: reading.sourceUrl } : undefined}
        embed
      />
    );
  }

  if (busy !== null) return <OpeningScreen text={busy} fraction={downloaded} />;

  if (route) {
    if (!reading || reading.id !== route) return <OpeningScreen text={`${t("app.openingBook")}…`} />;
    return (
      <Reader
        key={reading.id}
        book={reading.book}
        bookId={reading.id}
        initial={reading.initial}
        onBack={() => {
          window.location.hash = "#/library";
        }}
        onProgress={(location, fraction) =>
          void saveProgress(reading.id, location, fraction).catch(() => undefined)
        }
        source={reading.sourceUrl ? { url: reading.sourceUrl } : undefined}
        originalFile={reading.file}
        plugins={reading.offer && [...BUILT_IN_PLUGINS, placeOfferPlugin(reading.offer)]}
      />
    );
  }

  if (convert) return <Converter route={convert} />;

  if (!libraryLoaded || !splashDone) return <Splash />;

  const shelf = books.filter((entry) => !removed.some(({ id }) => id === entry.id));
  const view = startView(hash, shelf.length > 0 || isReturning());

  return (
    <Library
      view={view}
      books={shelf}
      loaded={libraryLoaded}
      error={error}
      installable={install !== null}
      onOpenFile={(file) => void openFile(file, file.name)}
      onOpenUrl={(url) => void openRemote(url)}
      onOpenFree={(url) => {
        const saved = shelf.find((entry) => entry.sourceUrl === url);
        if (saved) window.location.hash = `#/read/${saved.id}`;
        else void openRemote(url);
      }}
      onOpenEntry={(entry) => {
        window.location.hash = `#/read/${entry.id}`;
      }}
      removed={removed}
      onRemove={remove}
      onRestore={({ id }) => bringBack((entry) => entry.id === id)}
      onHoldRemoved={hold}
      onSample={(sample) => {
        if (sample) {
          void openFile(sample.file, SAMPLE.name, { at: sample.at });
          return;
        }
        setBusy(t("app.downloadingSample"));
        fetch(SAMPLE.url)
          .then((response) => {
            if (!response.ok) throw new Error(t("app.sampleFailed", { status: response.status }));
            return response.blob();
          })
          .then((blob) => openFile(blob, SAMPLE.name))
          .catch((failure: unknown) => {
            setBusy(null);
            setError(message(failure));
          });
      }}
      onInstall={() => {
        void install?.prompt();
        setInstall(null);
      }}
    />
  );
}
