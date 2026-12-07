import { useT } from "../i18n/I18nProvider.tsx";
import { ReaderNotice } from "./ReaderNotice.tsx";

export function TextFixNotice({ enabled, onChange }: { enabled: boolean; onChange(enabled: boolean): void }) {
  const t = useT();
  return (
    <ReaderNotice>
      <span>{enabled ? t("textFix.fixed") : t("textFix.broken")}</span>
      <button className="pt-button secondary" onClick={() => onChange(!enabled)}>
        {enabled ? t("textFix.keep") : t("textFix.fix")}
      </button>
    </ReaderNotice>
  );
}
