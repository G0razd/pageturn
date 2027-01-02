import { useEffect, useRef, useState } from "react";
import type { Book } from "../book/types.ts";

export function useCompletedBook(book: Book, onTextFix: () => void) {
  const [, setCompleted] = useState<Book | null>(null);
  const latest = useRef(onTextFix);
  latest.current = onTextFix;

  useEffect(() => {
    if (book.kind !== "paged" || !book.complete) return;
    let isOpen = true;
    void book.complete.then(() => {
      if (!isOpen) return;
      setCompleted(book);
      if (book.textFix) latest.current();
    });
    return () => {
      isOpen = false;
    };
  }, [book]);
}
