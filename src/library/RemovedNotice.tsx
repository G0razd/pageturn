import { useT } from "../i18n/I18nProvider.tsx";
import type { LibraryEntry } from "./store.ts";

export function RemovedNotice({
  removed,
  onRestore,
  onHold,
}: {
  removed: LibraryEntry[];
  onRestore(entry: LibraryEntry): void;
  onHold(id: string, held: boolean): void;
}) {
  const t = useT();
  return (
    <div className="pt-removed" role="status">
      {removed.map((entry) => (
        <div
          className="pt-removed-book"
          key={entry.id}
          onPointerEnter={() => onHold(entry.id, true)}
          onPointerLeave={() => onHold(entry.id, false)}
          onFocus={() => onHold(entry.id, true)}
          onBlur={() => onHold(entry.id, false)}
        >
          <span>{t("shelf.removed", { title: entry.title })}</span>
          <button className="pt-button secondary" onClick={() => onRestore(entry)}>
            {t("presets.undo")}
          </button>
        </div>
      ))}
    </div>
  );
}
