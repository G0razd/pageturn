import { useCallback, useEffect, useRef, useState } from "react";
import type { Location } from "../book/types.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { Icon } from "../ui/Icon.tsx";
import { useDismiss } from "../ui/useDismiss.ts";
import { appShell } from "../shell.ts";
import { buildEmbedCode, buildShareUrl } from "./links.ts";
import "./share.css";

type Copied = "link" | "embed" | null;

export function ShareMenu({
  title,
  sourceUrl,
  location,
  embed,
  labelled,
}: {
  title: string;
  sourceUrl?: string;
  location: Location;
  embed?: boolean;
  labelled?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<Copied>(null);
  const root = useRef<HTMLDivElement>(null);
  const origin = appShell()?.webApp ?? window.location.origin;

  useDismiss(
    root,
    open,
    useCallback(() => setOpen(false), []),
  );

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
        {t("share.openInPageturn")}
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
        className={
          labelled ? `pt-menu-item${open ? " active" : ""}` : `pt-icon-button${open ? " active" : ""}`
        }
        onClick={() => setOpen(!open)}
        aria-label={labelled ? undefined : t("share.button")}
        aria-expanded={open}
        title={t("share.button")}
      >
        <Icon name="share" />
        {labelled && <span>{t("share.button")}</span>}
      </button>
      {open && (
        <div className="pt-share-panel" role="dialog" aria-label={t("share.dialog")}>
          {sourceUrl ? (
            <>
              <div className="pt-share-row">
                <button className="pt-button secondary" onClick={() => copy("link", link)}>
                  {copied === "link" ? t("share.copied") : t("share.copyLink")}
                </button>
                {typeof navigator.share === "function" && (
                  <button
                    className="pt-button secondary"
                    onClick={() => void navigator.share({ title, url: link }).catch(() => undefined)}
                  >
                    {t("share.share")}
                  </button>
                )}
              </div>
              <p className="pt-muted">{t("share.linkNote")}</p>
              <label className="pt-share-label" htmlFor="pt-embed-code">
                {t("share.embedCode")}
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
                {copied === "embed" ? t("share.copied") : t("share.copy")}
              </button>
            </>
          ) : (
            <p className="pt-muted">{t("share.local")}</p>
          )}
        </div>
      )}
    </div>
  );
}
