import { parseConvertRoute } from "../convert/route.ts";
import { startView } from "./start.ts";

export interface BookMark {
  books: number;
  fromShelf: boolean;
}

export interface WayOut {
  back: number;
  replace: boolean;
}

export const isBook = (hash: string) => /^#\/read\/./.test(hash);

export function readMark(state: unknown): BookMark {
  const mark = (state as { bookMark?: BookMark } | null)?.bookMark;
  return mark ?? { books: 1, fromShelf: false };
}

export function markFrom(hash: string, state: unknown, returning: boolean): BookMark {
  if (isBook(hash)) {
    const under = readMark(state);
    return { ...under, books: under.books + 1 };
  }
  return { books: 1, fromShelf: !parseConvertRoute(hash) && startView(hash, returning) === "library" };
}

export const wayOut = ({ books, fromShelf }: BookMark): WayOut =>
  fromShelf ? { back: books, replace: false } : { back: books - 1, replace: true };

export function enterBook(id: string, returning: boolean) {
  const target = `#/read/${id}`;
  const { hash } = window.location;
  if (hash === target) return;
  const bookMark = markFrom(hash, window.history.state, returning);
  window.history.pushState(null, "");
  window.location.replace(target);
  window.history.replaceState({ bookMark }, "");
}

let leaving = false;

export function leaveBook(to: string) {
  if (leaving) return;
  const { back, replace } = wayOut(readMark(window.history.state));
  if (back === 0) {
    window.location.replace(to);
    return;
  }
  leaving = true;
  const onLanded = () => {
    leaving = false;
    if (replace) window.location.replace(to);
  };
  window.addEventListener("popstate", onLanded, { once: true });
  window.history.go(-back);
}
