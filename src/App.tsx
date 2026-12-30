import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { openBook } from "./book/open.ts";
import { Converter } from "./convert/Converter.tsx";
import { parseConvertRoute } from "./convert/route.ts";
import { parseSendRoute } from "./handover/route.ts";
import { SendBooks } from "./handover/SendBooks.tsx";
import { useDocumentLocale } from "./i18n/I18nProvider.tsx";
import { t } from "./i18n/translate.ts";
import { unitCount, type Book, type Location } from "./book/types.ts";
import { enterBook, isBook, leaveBook } from "./library/bookHistory.ts";
import { SAMPLE } from "./library/hero.ts";
import { Library } from "./library/Library.tsx";
import { isDeepLink, isReturning, rememberReturning, splashRemaining, startView } from "./library/start.ts";
import { entryId } from "./library/entryId.ts";
import { getEntry, listBooks, loadFile, saveBook, type LibraryEntry } from "./library/store.ts";
import { placeInBook } from "./library/placeInBook.ts";
import { placeKeeper, type PlaceKeeper } from "./library/placeKeeper.ts";
import { startPlace } from "./library/startPlace.ts";
import { thumbnail } from "./library/thumbnail.ts";
import { useRemovedBooks } from "./library/useRemovedBooks.ts";
import { BUILT_IN_PLUGINS } from "./plugins/builtIn.ts";
import { onLaunch, startedByNavigation } from "./pwa.ts";
import { EmbedStatus } from "./remote/EmbedStatus.tsx";
import { fetchBook } from "./remote/fetchBook.ts";
import { describeProgress } from "./remote/progress.ts";
import { useOpening, type OpeningTask } from "./remote/useOpening.ts";
import { placeOfferPlugin, type OfferedPlace } from "./reader/PlaceOffer.tsx";
import { Reader } from "./reader/Reader.tsx";
import { OpeningFrame, OpeningScreen } from "./ui/OpeningScreen.tsx";
import { PasswordForm } from "./ui/PasswordForm.tsx";
import { SYNC_HASH } from "./sync/route.ts";
import { useSync } from "./sync/useSync.ts";
import { Splash } from "./ui/Splash.tsx";
import { appShell, BRING_HASH } from "./shell.ts";
import { addressWithoutLink, isSameLink, parseLaunchParams } from "./share/links.ts";

interface Reading {
  id: string;
  book: Book;
  initial: Location;
  file: Blob;
  places?: PlaceKeeper;
  sourceUrl?: string;
  offer?: OfferedPlace;
}

interface Problem {
  text: string;
  over: string | null;
}

interface OpenOptions {
  sourceUrl?: string;
  at?: Location | null;
  embed?: boolean;
}

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}

const LIBRARY = "#/library";
const WEB_PAGES = !import.meta.env.APP_ONLY;
const FAILED_LINK_KEPT_MS = 3000;

const readRoute = () => /^#\/read\/(.+)$/.exec(window.location.hash)?.[1] ?? null;

const readConvert = () => parseConvertRoute(window.location.hash);

const downloadProxy = (url: string) =>
  appShell()?.download(url) ?? `/api/fetch?url=${encodeURIComponent(url)}`;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const launch = parseLaunchParams(window.location.search, window.location.hash);
const embedded = launch?.embed === true;
const handedOverAtStart = startedByNavigation() ? launch : null;

const hasLaunchLink = () => parseLaunchParams(window.location.search, window.location.hash) !== null;

function forgetLaunchLink() {
  if (embedded || !hasLaunchLink()) return;
  const { pathname, hash } = window.location;
  window.history.replaceState(null, "", addressWithoutLink(pathname, hash));
}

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
  const [problem, setProblem] = useState<Problem | null>(null);
  const [install, setInstall] = useState<InstallPrompt | null>(null);

  const place = useRef<Location | null>(null);
  const send = useMemo(() => parseSendRoute(hash), [hash]);
  const waitingForRoute = route !== null && reading?.id !== route;

  const { opening, question, run, abandon, leave } = useOpening({
    initialText: launch && !embedded ? t("app.downloading") : null,
    canLeave: !embedded,
    onLeave() {
      if (waitingForRoute) leaveBook(LIBRARY);
      if (!hasLaunchLink()) return;
      window.history.replaceState(null, "", `${window.location.pathname}${LIBRARY}`);
      setHash(LIBRARY);
    },
    onError(failure) {
      setProblem({ text: message(failure), over: waitingForRoute ? null : route });
      if (waitingForRoute) leaveBook("#/");
      window.setTimeout(forgetLaunchLink, FAILED_LINK_KEPT_MS);
    },
  });

  const refresh = useCallback(() => {
    listBooks()
      .then(setBooks, () => setBooks([]))
      .finally(() => setLibraryLoaded(true));
  }, []);

  useEffect(() => {
    const onHash = ({ oldURL }: HashChangeEvent) => {
      if (!embedded) abandon();
      if (!isBook(new URL(oldURL).hash)) setProblem((shown) => (shown?.over === null ? null : shown));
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
  }, [abandon]);

  const keepPlaces = useCallback(
    (id: string, book: Book, saved: Location | undefined, stored: boolean) =>
      placeKeeper(
        id,
        saved,
        () => {
          if (stored) setProblem({ text: t("app.placeNotKept"), over: id });
        },
        unitCount(book),
        (saved) => placeInBook(book, saved),
      ),
    [],
  );

  const followPlace = (newer: Location | undefined) => {
    if (newer) place.current = newer;
    return newer;
  };

  const { removed, remove, bringBack, hold } = useRemovedBooks(refresh);

  const sync = useSync(!embedded, refresh);
  const { arrive, catchUp, changed } = sync;

  useEffect(refresh, [refresh]);

  useEffect(changed, [changed, books]);

  useEffect(() => {
    if (splashDone) return;
    const timer = window.setTimeout(() => setSplashDone(true), splashDelay);
    return () => window.clearTimeout(timer);
  }, [splashDone]);

  const showBook = useCallback(
    async (task: OpeningTask, file: Blob, name: string, options: OpenOptions = {}) => {
      const { signal } = task;
      signal.throwIfAborted();
      task.show(t("app.opening", { name }));
      let id = entryId(name, file.size);
      if (!options.embed) bringBack((entry) => entryId(entry.name, entry.size) === id);
      let locked = false;
      const book = await openBook(file, name, (wrong) => {
        locked = true;
        return task.askPassword(wrong);
      });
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
      const sourceUrl = options.sourceUrl ?? unsaved.get(id)?.sourceUrl;
      const cover = locked ? undefined : await thumbnail(book);
      if (signal.aborted) return book.destroy();
      const { entry: saved, kept } = await saveBook(file, name, book, cover, sourceUrl);
      id = saved.id;
      const placed = kept && (await arrive()) ? await getEntry(id).catch(() => undefined) : undefined;
      const entry = placed ?? saved;
      if (kept) {
        rememberReturning();
        unsaved.delete(id);
      } else unsaved.set(id, { file, name, sourceUrl });
      if (signal.aborted) {
        refresh();
        return book.destroy();
      }
      const { start, other } = startPlace({ ...entry, location: placeInBook(book, entry) }, options.at);
      place.current = null;
      setReading({
        id,
        book,
        file,
        initial: start,
        places: keepPlaces(id, book, entry.location, kept),
        offer: other && { other, from: options.sourceUrl ? "link" : "preview" },
        sourceUrl,
      });
      if (!kept) setProblem({ text: t("app.notKept"), over: id });
      setRoute(id);
      forgetLaunchLink();
      enterBook(id, isReturning());
    },
    [bringBack, refresh, keepPlaces, arrive],
  );

  const openFile = useCallback(
    (file: Blob, name: string, options?: OpenOptions) => {
      setProblem(null);
      return run(t("app.opening", { name }), (task) => showBook(task, file, name, options));
    },
    [run, showBook],
  );

  const openRemote = useCallback(
    (url: string, at?: Location | null, embed?: boolean) => {
      setProblem(null);
      if (!embed) bringBack((entry) => entry.sourceUrl === url);
      return run(t("app.downloading"), async (task) => {
        const { blob, name } = await fetchBook(
          url,
          (loaded, total) =>
            task.show(describeProgress(loaded, total), total ? Math.min(1, loaded / total) : null),
          downloadProxy,
          task.signal,
        );
        await showBook(task, blob, name, { sourceUrl: url, at, embed });
      });
    },
    [run, showBook, bringBack],
  );

  const launched = useRef(false);
  useEffect(() => {
    if (!launch || launched.current) return;
    launched.current = true;
    void openRemote(launch.url, launch.at, launch.embed);
  }, [openRemote]);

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
    setProblem(null);
    void run(`${t("app.openingBook")}…`, async ({ signal, askPassword }) => {
      await catchUp();
      const entry = await getEntry(route).catch(() => undefined);
      const kept = await loadFile(route).catch(() => undefined);
      const stored = kept ?? unsaved.get(route)?.file;
      signal.throwIfAborted();
      if (!stored) throw new Error(t("app.bookMissing"));
      const book = await openBook(stored, entry?.name ?? unsaved.get(route)?.name ?? "book", askPassword);
      if (signal.aborted) return book.destroy();
      place.current = null;
      setReading({
        id: route,
        book,
        file: stored,
        initial: (entry && placeInBook(book, entry)) ?? { unit: 0, progress: 0 },
        places: keepPlaces(route, book, entry?.location, kept !== undefined),
        sourceUrl: entry?.sourceUrl ?? unsaved.get(route)?.sourceUrl,
      });
      if (!kept) setProblem({ text: t("app.notKept"), over: route });
    });
  }, [route, reading, refresh, run, keepPlaces, catchUp]);

  useEffect(
    () =>
      onLaunch(
        (file) => void openFile(file, file.name),
        (link, first) => {
          if (first && isSameLink(handedOverAtStart, link)) return;
          void openRemote(link.url, link.at);
        },
      ),
    [openFile, openRemote],
  );

  useEffect(
    () =>
      appShell()?.onBook((file) => {
        if (file) void openFile(file, file.name);
        else setProblem({ text: t("error.unreadable"), over: readRoute() });
      }),
    [openFile],
  );

  if (embedded) {
    if (!reading)
      return <EmbedStatus busy={opening?.text ?? null} question={question} error={problem?.text ?? null} />;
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

  if (question)
    return (
      <OpeningFrame title="Pageturn">
        <PasswordForm question={question} />
      </OpeningFrame>
    );

  if (opening) return <OpeningScreen text={opening.text} fraction={opening.fraction} onCancel={leave} />;

  if (route) {
    if (!reading || reading.id !== route) return <OpeningScreen text={`${t("app.openingBook")}…`} />;
    return (
      <Reader
        key={reading.id}
        book={reading.book}
        bookId={reading.id}
        initial={place.current ?? reading.initial}
        onBack={() => {
          leaveBook(LIBRARY);
        }}
        onProgress={(location, fraction, moved) => {
          place.current = location;
          return reading.places?.save(location, fraction, moved).then((newer) => {
            changed();
            return followPlace(newer);
          });
        }}
        newerPlace={async () => {
          await catchUp();
          return followPlace(await reading.places?.newer());
        }}
        source={reading.sourceUrl ? { url: reading.sourceUrl } : undefined}
        originalFile={reading.file}
        problem={
          problem?.over === reading.id ? { text: problem.text, onClose: () => setProblem(null) } : undefined
        }
        plugins={reading.offer && [...BUILT_IN_PLUGINS, placeOfferPlugin(reading.offer)]}
      />
    );
  }

  const shell = appShell();
  if (shell && hash === BRING_HASH) return <shell.Bring onBrought={refresh} />;
  if (WEB_PAGES && convert) return <Converter route={convert} />;
  if (WEB_PAGES && send) return <SendBooks target={send.target} />;

  if (!libraryLoaded || !splashDone) return <Splash />;

  if (sync.parts && hash === SYNC_HASH) return <sync.parts.SyncPage client={sync.parts.client} />;

  const shelf = books.filter((entry) => !removed.some(({ id }) => id === entry.id));
  const returning = shelf.length > 0 || isReturning();
  const view = shell ? "library" : startView(hash, returning);

  return (
    <Library
      view={view}
      books={shelf}
      loaded={libraryLoaded}
      sync={sync.parts}
      error={problem && problem.over === null ? problem.text : null}
      installable={install !== null}
      onOpenFile={(file) => (shell ? shell.openPicked(file) : void openFile(file, file.name))}
      onOpenUrl={(url) => void openRemote(url)}
      onOpenFree={(url) => {
        const saved = shelf.find((entry) => entry.sourceUrl === url);
        if (saved) enterBook(saved.id, returning);
        else void openRemote(url);
      }}
      onOpenEntry={(entry) => {
        enterBook(entry.id, returning);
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
        setProblem(null);
        void run(t("app.downloadingSample"), async (task) => {
          const response = await fetch(SAMPLE.url, { signal: task.signal }).catch((failure: unknown) => {
            if (task.signal.aborted) throw failure;
            throw new Error(t("error.unreachable"), { cause: failure });
          });
          if (!response.ok) throw new Error(t("app.sampleFailed", { status: response.status }));
          await showBook(task, await response.blob(), SAMPLE.name);
        });
      }}
      onInstall={() => {
        void install?.prompt();
        setInstall(null);
      }}
    />
  );
}
