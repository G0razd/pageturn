import { useT } from "../i18n/I18nProvider.tsx";

export function TextFixNotice({ enabled, onChange }: { enabled: boolean; onChange(enabled: boolean): void }) {
  const t = useT();
  return (
    <div className="pt-text-fix-notice" role="status">
      <span>{enabled ? t("textFix.fixed") : t("textFix.broken")}</span>
      <button className="pt-button secondary" onClick={() => onChange(!enabled)}>
        {enabled ? t("textFix.keep") : t("textFix.fix")}
      </button>
    </div>
  );
}
