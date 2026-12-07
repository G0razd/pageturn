import { useCallback, useEffect, useState } from "react";
import { openBook } from "./book/open.ts";
import type { Book, Location } from "./book/types.ts";
import { Library } from "./library/Library.tsx";
import {
  entryId,
  getEntry,
  listBooks,
  loadFile,
  removeBook,
  saveBook,
  saveProgress,
  type LibraryEntry,
} from "./library/store.ts";
import { thumbnail } from "./library/thumbnail.ts";
import { onLaunchFiles } from "./pwa.ts";
import { Reader } from "./reader/Reader.tsx";
import { LayoutProgress } from "./reader/LayoutProgress.tsx";

const SAMPLE = { url: "/samples/alice-in-wonderland.azw3", name: "alice-in-wonderland.azw3" };

interface Reading {
  id: string;
  book: Book;
  initial: Location;
}

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
}

const readRoute = () => /^#\/read\/(.+)$/.exec(window.location.hash)?.[1] ?? null;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const unsaved = new Map<string, { file: Blob; name: string }>();

export function App() {
  const [route, setRoute] = useState(readRoute);
  const [books, setBooks] = useState<LibraryEntry[]>([]);
  const [reading, setReading] = useState<Reading | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [install, setInstall] = useState<InstallPrompt | null>(null);

  const refresh = useCallback(() => {
    listBooks().then(setBooks, () => setBooks([]));
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener("hashchange", onHash);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  useEffect(refresh, [refresh]);

  const openFile = useCallback(async (file: Blob, name: string) => {
    setBusy(`Opening “${name}”…`);
    setError(null);
    try {
      const book = await openBook(file, name);
      let id = entryId(name, file.size);
      let initial: Location = { unit: 0, progress: 0 };
      try {
        const entry = await saveBook(file, name, book, await thumbnail(book));
        id = entry.id;
        initial = entry.location ?? initial;
      } catch {
        unsaved.set(id, { file, name });
      }
      setReading({ id, book, initial });
      setRoute(id);
      window.location.hash = `#/read/${id}`;
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => onLaunchFiles((file) => void openFile(file, file.name)), [openFile]);

  useEffect(() => {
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
        if (!stored) throw new Error("This book is no longer in your library. Open the file again.");
        const book = await openBook(stored, entry?.name ?? unsaved.get(route)?.name ?? "book");
        if (cancelled) return book.destroy();
        setReading({ id: route, book, initial: entry?.location ?? { unit: 0, progress: 0 } });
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

  if (route) {
    if (!reading || reading.id !== route)
      return (
        <div className="pt-opening">
          <LayoutProgress done={0} total={1} label="Opening book" />
        </div>
      );
    return (
      <Reader
        key={reading.id}
        book={reading.book}
        initial={reading.initial}
        onBack={() => {
          window.location.hash = "#/";
        }}
        onProgress={(location, fraction) =>
          void saveProgress(reading.id, location, fraction).catch(() => undefined)
        }
      />
    );
  }

  return (
    <Library
      books={books}
      busy={busy}
      error={error}
      installable={install !== null}
      onOpenFile={(file) => void openFile(file, file.name)}
      onOpenEntry={(entry) => {
        window.location.hash = `#/read/${entry.id}`;
      }}
      onRemove={(entry) => void removeBook(entry.id).then(refresh)}
      onSample={() => {
        setBusy("Downloading the sample book…");
        fetch(SAMPLE.url)
          .then((response) => {
            if (!response.ok)
              throw new Error(`The sample could not be downloaded (HTTP ${response.status}).`);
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
