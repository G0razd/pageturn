import { useEffect, useRef, useState } from "react";
import { openBook } from "../book/open.ts";
import type { Book } from "../book/types.ts";
import { usePasswordQuestion, type PasswordQuestion } from "../ui/usePasswordQuestion.ts";
import { fetchBook, type DownloadProxy } from "../remote/fetchBook.ts";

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
  | { status: "ready"; book: Book; file?: Blob }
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

  useEffect(() => {
    let live = true;
    const download = new AbortController();
    let opened: Book | undefined;
    const report = (next: Opening) => {
      if (live) setState({ source: { book, file, url, fileName }, opening: next });
    };
    const load = async () => {
      if (file) return { blob: file, name: fileName ?? nameOf(file) };
      const fetched = await fetchBook(
        absoluteUrl(url!),
        (loaded, total) => report({ status: "downloading", loaded, total }),
        latest.current.proxy,
        download.signal,
      );
      return { blob: fetched.blob, name: fileName ?? fetched.name };
    };
    const open = async () => {
      try {
        const { blob, name } = await load();
        report(OPENING);
        opened = await openBook(blob, name, askUntil(download.signal));
        if (!live) return opened.destroy();
        report({ status: "ready", book: opened, file: blob });
        latest.current.onOpen?.(opened);
      } catch (failure) {
        if (!live) return;
        report({ status: "failed", error: asError(failure) });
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
  }, [book, file, url, fileName, askUntil]);

  if (book) return { status: "ready", book };
  if (question) return { status: "locked", question };
  return isSameSource(state.source, source) ? state.opening : OPENING;
}
