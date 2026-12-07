import { useState } from "react";
import { coverBackground } from "./shelf.ts";
import type { LibraryEntry } from "./store.ts";

export function BookCover({ entry }: { entry: Pick<LibraryEntry, "title" | "author" | "cover"> }) {
  const [loaded, setLoaded] = useState(false);
  const [broken, setBroken] = useState(false);

  if (entry.cover && !broken) {
    return (
      <span className={`pt-cover-art${loaded ? "" : " loading"}`}>
        <img
          src={entry.cover}
          alt=""
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={() => setBroken(true)}
        />
      </span>
    );
  }

  return (
    <span className="pt-cover-art generated" style={{ background: coverBackground(entry.title) }}>
      <span className="pt-cover-title">{entry.title}</span>
      {entry.author && <span className="pt-cover-author">{entry.author}</span>}
    </span>
  );
}
