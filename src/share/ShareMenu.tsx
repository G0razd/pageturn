import { useEffect, useRef, useState } from "react";
import type { Location } from "../book/types.ts";
import { Icon } from "../ui/Icon.tsx";
import { buildEmbedCode, buildShareUrl } from "./links.ts";
import "./share.css";

type Copied = "link" | "embed" | null;

export function ShareMenu({
  title,
  sourceUrl,
  location,
  embed,
}: {
  title: string;
  sourceUrl?: string;
  location: Location;
  embed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<Copied>(null);
  const root = useRef<HTMLDivElement>(null);
  const origin = window.location.origin;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  if (embed && sourceUrl)
    return (
      <a
        className="pt-link-button pt-open-full"
        href={buildShareUrl(origin, sourceUrl, location)}
        target="_blank"
        rel="noreferrer"
      >
        Open in Pageturn
      </a>
    );

  const copy = (kind: Exclude<Copied, null>, text: string) => {
    navigator.clipboard.writeText(text).then(
      () => setCopied(kind),
      () => setCopied(null),
    );
  };

  const link = sourceUrl ? buildShareUrl(origin, sourceUrl, location) : "";
  const code = sourceUrl ? buildEmbedCode(origin, sourceUrl, title) : "";

  return (
    <div className="pt-share" ref={root}>
      <button
        className={`pt-icon-button${open ? " active" : ""}`}
        onClick={() => setOpen(!open)}
        aria-label="Share"
        aria-expanded={open}
        title="Share"
      >
        <Icon name="share" />
      </button>
      {open && (
        <div className="pt-share-panel" role="dialog" aria-label="Share this book">
          {sourceUrl ? (
            <>
              <div className="pt-share-row">
                <button className="pt-button secondary" onClick={() => copy("link", link)}>
                  {copied === "link" ? "Copied" : "Copy link"}
                </button>
                {typeof navigator.share === "function" && (
                  <button
                    className="pt-button secondary"
                    onClick={() => void navigator.share({ title, url: link }).catch(() => undefined)}
                  >
                    Share…
                  </button>
                )}
              </div>
              <p className="pt-muted">The link opens the book at this page.</p>
              <label className="pt-share-label" htmlFor="pt-embed-code">
                Embed code
              </label>
              <textarea
                id="pt-embed-code"
                className="pt-share-code"
                readOnly
                rows={4}
                value={code}
                onFocus={(event) => event.currentTarget.select()}
              />
              <button className="pt-button secondary" onClick={() => copy("embed", code)}>
                {copied === "embed" ? "Copied" : "Copy"}
              </button>
            </>
          ) : (
            <p className="pt-muted">
              Local files can’t be shared. Open the book from a link to make it shareable.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
