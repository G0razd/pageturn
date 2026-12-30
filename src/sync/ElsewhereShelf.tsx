import { useT } from "../i18n/I18nProvider.tsx";
import { formatPercent } from "../i18n/translate.ts";
import { Icon } from "../ui/Icon.tsx";
import type { SyncClient } from "./client.ts";
import { useAction } from "./useAction.ts";
import { useSyncView } from "./useSyncView.ts";
import "./sync.css";

export function ElsewhereShelf({ client, onBrowse }: { client: SyncClient; onBrowse(): void }) {
  const t = useT();
  const view = useSyncView(client);
  const { busy, problem, act } = useAction();
  if (view.stage !== "on" || view.elsewhere.length === 0) return null;
  return (
    <section className="pt-bookshelf" aria-labelledby="elsewhere-title">
      <h2 id="elsewhere-title">{t("sync.elsewhere")}</h2>
      <p className="pt-muted">{t("sync.elsewhereNote")}</p>
      {problem && (
        <p className="pt-error" role="alert">
          {t(problem)}
        </p>
      )}
      <ul className="pt-elsewhere">
        {view.elsewhere.map(({ mark, title, author, name, place }) => (
          <li key={mark}>
            <span className="pt-book-info">
              <span className="pt-book-title">{title || name}</span>
              <span className="pt-book-author">
                {[author, name, formatPercent(place?.fraction ?? 0)].filter(Boolean).join(" · ")}
              </span>
            </span>
            <button
              className="pt-button secondary"
              onClick={onBrowse}
              aria-label={`${t("sync.openFile")}: ${title || name}`}
            >
              {t("sync.openFile")}
            </button>
            <button
              className="pt-icon-button"
              disabled={busy}
              onClick={() => void act(() => client.forget(mark))}
              aria-label={t("shelf.remove", { title: title || name })}
            >
              <Icon name="trash" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
