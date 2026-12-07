import { useT } from "../i18n/I18nProvider.tsx";
import { formatPercent } from "../i18n/translate.ts";

export function LayoutProgress({ done, total, label }: { done: number; total: number; label?: string }) {
  const t = useT();
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="pt-layout-progress" role="status">
      <div className="pt-skeleton-page" aria-hidden="true">
        {Array.from({ length: 9 }, (_, index) => (
          <span key={index} style={{ width: `${index % 4 === 3 ? 62 : 92 - (index % 3) * 6}%` }} />
        ))}
      </div>
      <p>
        {label ?? t("layout.typesetting")}… <span className="pt-muted">{formatPercent(percent / 100)}</span>
      </p>
      <div className="pt-meter">
        <span style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
    </div>
  );
}
