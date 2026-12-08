import { useT } from "../i18n/I18nProvider.tsx";
import { Icon } from "../ui/Icon.tsx";
import { ruleError, type TextRule } from "./rules.ts";

export function RuleRow({
  rule,
  count,
  onChange,
  onRemove,
}: {
  rule: TextRule;
  count: number;
  onChange(rule: TextRule): void;
  onRemove(): void;
}) {
  const t = useT();
  const error = ruleError(rule);
  return (
    <li className="pt-rule">
      <div className="pt-rule-fields">
        <label className="pt-rule-field">
          <span>{t("rules.find")}</span>
          <input
            value={rule.find}
            spellCheck={false}
            aria-invalid={error !== null}
            onChange={(event) => onChange({ ...rule, find: event.target.value })}
          />
        </label>
        <label className="pt-rule-field">
          <span>{t("rules.replace")}</span>
          <input
            value={rule.replace}
            spellCheck={false}
            onChange={(event) => onChange({ ...rule, replace: event.target.value })}
          />
        </label>
      </div>
      <div className="pt-rule-options">
        <label>
          <input
            type="checkbox"
            checked={rule.regex}
            onChange={(event) => onChange({ ...rule, regex: event.target.checked })}
          />
          {t("rules.regex")}
        </label>
        <label>
          <input
            type="checkbox"
            checked={rule.caseSensitive}
            onChange={(event) => onChange({ ...rule, caseSensitive: event.target.checked })}
          />
          {t("rules.caseSensitive")}
        </label>
        <span className="pt-muted pt-rule-count">
          {rule.find && !error ? t("rules.inBook", { count }) : ""}
        </span>
        <button className="pt-icon-button" onClick={onRemove} aria-label={t("rules.removeRule")}>
          <Icon name="trash" />
        </button>
      </div>
      {error && (
        <p className="pt-rule-error" role="alert">
          {t("rules.invalid", { message: error })}
        </p>
      )}
    </li>
  );
}
