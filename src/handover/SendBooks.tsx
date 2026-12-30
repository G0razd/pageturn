import { useEffect, useState } from "react";
import { downloadBlob } from "../export/download.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { LanguageSwitcher } from "../i18n/LanguageSwitcher.tsx";
import { formatSize } from "../remote/progress.ts";
import { Icon } from "../ui/Icon.tsx";
import { collectLibrary } from "./collect.ts";
import "./handover.css";
import { PACK_EXTENSION, writePack, type PackContents } from "./pack.ts";
import type { SendRoute } from "./route.ts";

type Sending = "ready" | "sending" | "sent" | "failed";

async function sendPack(pack: Blob, { port, key }: SendRoute) {
  const response = await fetch(`http://127.0.0.1:${port}/${key}`, { method: "POST", body: pack });
  if (!response.ok) throw new Error(`The app answered ${response.status}`);
}

export function SendBooks({ target }: { target: SendRoute | null }) {
  const t = useT();
  const [library, setLibrary] = useState<PackContents | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [state, setState] = useState<Sending>("ready");

  useEffect(() => {
    void collectLibrary().then(setLibrary, () => setUnreadable(true));
  }, []);

  const send = () => {
    if (!library || !target) return;
    setState("sending");
    sendPack(writePack(library), target).then(
      () => setState("sent"),
      () => setState("failed"),
    );
  };

  const save = () => library && void downloadBlob(writePack(library), `pageturn-books${PACK_EXTENSION}`);

  const count = library?.books.length ?? 0;
  const size = library?.books.reduce((sum, { file }) => sum + file.size, 0) ?? 0;

  return (
    <div className="pt-library">
      <header className="pt-brandbar">
        <a className="pt-brand" href="#/library">
          <img src="/icon.svg" alt="" width={28} height={28} />
          Pageturn
        </a>
        <nav>
          <LanguageSwitcher />
        </nav>
      </header>
      <main className="pt-handover" aria-busy={(!library && !unreadable) || state === "sending"}>
        <Icon name="book" />
        <h1>{t("send.title")}</h1>
        {unreadable && (
          <p className="pt-error" role="alert">
            {t("send.unreadable")}
          </p>
        )}
        {library && count === 0 && <p>{t("send.empty")}</p>}
        {count > 0 && state !== "sent" && (
          <>
            <p>{t("send.count", { count, size: formatSize(size) })}</p>
            {state === "failed" && (
              <p className="pt-error" role="alert">
                {t("send.failed")}
              </p>
            )}
            {target && (
              <button className="pt-button" onClick={send} disabled={state === "sending"}>
                {t(state === "sending" ? "send.sending" : "send.button")}
              </button>
            )}
            <button
              className={`pt-button${target ? " secondary" : ""}`}
              onClick={save}
              disabled={state === "sending"}
            >
              {t("send.save")}
            </button>
            <p className="pt-muted">{t("send.stay")}</p>
          </>
        )}
        {library && library.missing.length > 0 && (
          <p className="pt-muted">{t("bring.behind", { titles: library.missing.join(", ") })}</p>
        )}
        {state === "sent" && (
          <>
            <p role="status">{t("send.sent")}</p>
            <p className="pt-muted">{t("send.stay")}</p>
          </>
        )}
      </main>
    </div>
  );
}
