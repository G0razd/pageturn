import { useT } from "../i18n/I18nProvider.tsx";
import { ReaderNotice } from "./ReaderNotice.tsx";

export function TextFixNotice({
  paged,
  enabled,
  onChange,
}: {
  paged: boolean;
  enabled: boolean;
  onChange(enabled: boolean): void;
}) {
  const t = useT();
  const message = paged
    ? enabled
      ? "textFix.fixed"
      : "textFix.broken"
    : enabled
      ? "textFix.bookFixed"
      : "textFix.bookBroken";
  return (
    <ReaderNotice>
      <span>{t(message)}</span>
      <button className="pt-button secondary" onClick={() => onChange(!enabled)}>
        {enabled ? t("textFix.keep") : t("textFix.fix")}
      </button>
    </ReaderNotice>
  );
}
