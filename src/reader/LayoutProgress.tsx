import type { ReactNode } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { formatPercent } from "../i18n/translate.ts";

export function ProgressCard({ text, fraction }: { text: ReactNode; fraction: number | null }) {
  return (
    <div className="pt-layout-progress" role="status">
      <div className="pt-skeleton-page" aria-hidden="true">
        {Array.from({ length: 9 }, (_, index) => (
          <span key={index} style={{ width: `${index % 4 === 3 ? 62 : 92 - (index % 3) * 6}%` }} />
        ))}
      </div>
      <p>{text}</p>
      <div className={fraction === null ? "pt-meter pt-meter-busy" : "pt-meter"}>
        <span style={fraction === null ? undefined : { transform: `scaleX(${fraction})` }} />
      </div>
    </div>
  );
}

export function LayoutProgress({ done, total, label }: { done: number; total: number; label?: string }) {
  const t = useT();
  const fraction = total > 0 ? Math.round((done / total) * 100) / 100 : 0;
  return (
    <ProgressCard
      text={
        <>
          {label ?? t("layout.typesetting")}… <span className="pt-muted">{formatPercent(fraction)}</span>
        </>
      }
      fraction={fraction}
    />
  );
}
