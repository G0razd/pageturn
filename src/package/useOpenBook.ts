import { useCallback, useEffect, useRef, useState } from "react";
import { openArrivingPdf, openBook } from "../book/open.ts";
import type { Book } from "../book/types.ts";
import { usePasswordQuestion, type PasswordQuestion } from "../ui/usePasswordQuestion.ts";
import { startDownload, type DownloadProxy } from "../remote/fetchBook.ts";

export interface BookSource {
  book?: Book;
  file?: Blob;
  url?: string;
  fileName?: string;
}

export type Opening =
  | { status: "downloading"; loaded: number; total: number | null }
  | { status: "opening" }
  | { status: "locked"; question: PasswordQuestion }
  | { status: "ready"; book: Book; file?: Blob | Promise<Blob>; onPageError(failure: unknown): void }
  | { status: "failed"; error: Error };

interface OpenHandlers {
  proxy?: DownloadProxy;
  onOpen?(book: Book): void;
  onError?(error: Error): void;
}

const OPENING: Opening = { status: "opening" };

const isSameSource = (a: BookSource, b: BookSource) =>
  a.book === b.book && a.file === b.file && a.url === b.url && a.fileName === b.fileName;

const absoluteUrl = (url: string) =>
  URL.canParse(url, document.baseURI) ? new URL(url, document.baseURI).href : url;

const nameOf = (file: Blob) => (file instanceof File ? file.name : "book");

const asError = (failure: unknown) => (failure instanceof Error ? failure : new Error(String(failure)));

export function useOpenBook({ book, file, url, fileName }: BookSource, handlers: OpenHandlers): Opening {
  const source = { book, file, url, fileName };
  const [state, setState] = useState({ source, opening: OPENING });
  const { question, askUntil } = usePasswordQuestion();
  const latest = useRef(handlers);
  latest.current = handlers;
  const failedBooks = useRef(new WeakSet<Book>());
  const pageFailed = useCallback((failedBook: Book, failure: unknown) => {
    if (failedBooks.current.has(failedBook)) return;
    failedBooks.current.add(failedBook);
    latest.current.onError?.(asError(failure));
  }, []);

  useEffect(() => {
    let live = true;
    const download = new AbortController();
    let opened: Book | undefined;
    const report = (next: Opening) => {
      if (live) setState({ source: { book, file, url, fileName }, opening: next });
    };
    const askPassword = askUntil(download.signal);
    const openWhole = async (blob: Blob, name: string) => {
      report(OPENING);
      return { book: await openBook(blob, name, askPassword), file: blob };
    };
    const openLink = async () => {
      const { name, whole, arrivingPdf } = await startDownload(
        absoluteUrl(url!),
        (loaded, total) => {
          if (!opened) report({ status: "downloading", loaded, total });
        },
        latest.current.proxy,
        download.signal,
      );
      const title = fileName ?? name;
      const early = arrivingPdf && (await openArrivingPdf(arrivingPdf, title, askPassword));
      return early ? { book: early, file: whole } : openWhole(await whole, title);
    };
    const open = async () => {
      try {
        const ready = await (file ? openWhole(file, fileName ?? nameOf(file)) : openLink());
        const current = ready.book;
        opened = current;
        if (!live) return current.destroy();
        report({ status: "ready", ...ready, onPageError: (failure) => pageFailed(current, failure) });
        latest.current.onOpen?.(current);
        await ready.file;
      } catch (failure) {
        if (!live) return;
        download.abort();
        report({ status: "failed", error: asError(failure) });
        if (opened) failedBooks.current.add(opened);
        opened?.destroy();
        opened = undefined;
        latest.current.onError?.(asError(failure));
      }
    };

    report(OPENING);
    if (!book && (file || url)) void open();
    return () => {
      live = false;
      download.abort();
      opened?.destroy();
    };
  }, [book, file, url, fileName, askUntil, pageFailed]);

  if (book) return { status: "ready", book, onPageError: (failure) => pageFailed(book, failure) };
  if (question) return { status: "locked", question };
  return isSameSource(state.source, source) ? state.opening : OPENING;
}
