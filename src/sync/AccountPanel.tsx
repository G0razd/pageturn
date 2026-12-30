import { useState } from "react";
import { downloadBlob } from "../export/download.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import type { SyncClient } from "./client.ts";
import { SyncNote } from "./SyncNote.tsx";
import { useAction } from "./useAction.ts";

export function AccountPanel({
  client,
  email,
  syncing,
}: {
  client: SyncClient;
  email: string;
  syncing: boolean;
}) {
  const t = useT();
  const { busy, problem, act } = useAction();
  const [deleting, setDeleting] = useState(false);

  const download = async () => {
    const data = JSON.stringify(await client.accountData(), null, 2);
    downloadBlob(new Blob([data], { type: "application/json" }), "pageturn-account.json");
  };

  return (
    <div className="pt-sync-form">
      <p>{t("sync.signedInAs", { email })}</p>
      <SyncNote client={client} linked={false} />
      <div className="pt-sync-actions">
        <button className="pt-button" disabled={syncing} onClick={() => void client.run()}>
          {t(syncing ? "sync.syncing" : "sync.now")}
        </button>
        <button className="pt-button secondary" disabled={busy} onClick={() => void act(client.signOut)}>
          {t("sync.signOut")}
        </button>
      </div>
      <p className="pt-muted">{t("sync.signOutNote")}</p>
      {problem && (
        <p className="pt-error" role="alert">
          {t(problem)}
        </p>
      )}
      <h2>{t("sync.yourData")}</h2>
      <p className="pt-muted">{t("sync.stored")}</p>
      <div className="pt-sync-actions">
        <button className="pt-button secondary" disabled={busy} onClick={() => void act(download)}>
          {t("sync.download")}
        </button>
        {!deleting && (
          <button className="pt-button secondary" onClick={() => setDeleting(true)}>
            {t("sync.delete")}
          </button>
        )}
      </div>
      {deleting && (
        <div className="pt-sync-delete" role="group" aria-label={t("sync.delete")}>
          <p>{t("sync.deleteNote")}</p>
          <div className="pt-sync-actions">
            <button
              className="pt-button danger"
              disabled={busy}
              onClick={() => void act(client.deleteAccount)}
            >
              {t("sync.deleteConfirm")}
            </button>
            <button className="pt-button secondary" autoFocus onClick={() => setDeleting(false)}>
              {t("export.cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
