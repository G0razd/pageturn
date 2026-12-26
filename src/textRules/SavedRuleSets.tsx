import { useT } from "../i18n/I18nProvider.tsx";
import type { TextRuleSet } from "./rules.ts";

export function SavedRuleSets({
  title,
  note,
  sets,
  editing,
  onToggle,
  onEdit,
  onExport,
  onDelete,
}: {
  title: string;
  note?: string;
  sets: TextRuleSet[];
  editing: string;
  onToggle(set: TextRuleSet, enabled: boolean): void;
  onEdit(set: TextRuleSet): void;
  onExport(set: TextRuleSet): void;
  onDelete(set: TextRuleSet): void;
}) {
  const t = useT();
  if (!sets.length) return null;
  return (
    <section className="pt-rules-section">
      <h3>{title}</h3>
      {note && <p className="pt-muted pt-rules-note">{note}</p>}
      <ul className="pt-rule-sets">
        {sets.map((set) => (
          <li key={set.id} className={set.id === editing ? "editing" : ""}>
            <label className="pt-rule-set-name">
              <input
                type="checkbox"
                checked={set.enabled}
                onChange={(event) => onToggle(set, event.target.checked)}
              />
              <span>{set.name || t("rules.untitled")}</span>
              <span className="pt-muted">
                {set.scope === "book" ? t("rules.scopeBook") : t("rules.scopeAll")}
                {set.language ? ` · ${set.language}` : ""}
              </span>
            </label>
            <div className="pt-rule-set-actions">
              <button className="pt-link-button" onClick={() => onEdit(set)}>
                {t("rules.edit")}
              </button>
              <button className="pt-link-button" onClick={() => onExport(set)}>
                {t("rules.export")}
              </button>
              <button className="pt-link-button" onClick={() => onDelete(set)}>
                {t("rules.delete")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
