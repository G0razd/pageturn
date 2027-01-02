import type { Book } from "./types.ts";

export function withTitle(book: Book, title: string | undefined): Book {
  if (title === undefined) return book;
  return new Proxy(book, {
    get: (target, key) => (key === "title" ? title : Reflect.get(target, key)),
    set: (target, key, value) => key === "title" || Reflect.set(target, key, value),
  });
}
