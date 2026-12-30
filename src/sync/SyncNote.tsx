import { useT } from "../i18n/I18nProvider.tsx";
import { formatMoment } from "../i18n/translate.ts";
import type { MessageKey } from "../i18n/messages/en.ts";
import type { SyncClient, SyncProblem, SyncView } from "./client.ts";
import { SYNC_HASH } from "./route.ts";
import { useSyncView } from "./useSyncView.ts";
import "./sync.css";

const PROBLEM_TEXTS: Record<SyncProblem, MessageKey> = {
  offline: "sync.waiting",
  full: "sync.full",
  failed: "sync.waitingFailed",
};

function useNote(view: SyncView): { text: string; link: MessageKey } | null {
  const t = useT();
  if (view.stage === "loading") return null;
  if (view.stage === "out")
    return view.ended
      ? { text: t("sync.ended"), link: "sync.signIn" }
      : { text: t("sync.onlyHere"), link: "sync.setUp" };
  if (view.problem) return { text: t(PROBLEM_TEXTS[view.problem]), link: "sync.settings" };
  return {
    text: view.syncedAt === null ? t("sync.syncing") : t("sync.last", { time: formatMoment(view.syncedAt) }),
    link: "sync.settings",
  };
}

export function SyncNote({ client, linked = true }: { client: SyncClient; linked?: boolean }) {
  const t = useT();
  const note = useNote(useSyncView(client));
  if (!note) return null;
  return (
    <p className="pt-sync-note">
      {note.text} {linked && <a href={SYNC_HASH}>{t(note.link)}</a>}
    </p>
  );
}
