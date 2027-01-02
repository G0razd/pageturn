import type { ReactNode } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { ProgressCard } from "../reader/LayoutProgress.tsx";
import { themeStyle, useSettings } from "../reader/settings.ts";

export function OpeningFrame({
  title,
  contained,
  children,
}: {
  title?: string;
  contained?: boolean;
  children: ReactNode;
}) {
  const [settings] = useSettings();
  const Stage = contained ? "div" : "main";
  return (
    <div
      className={`pt-reader pt-opening theme-${settings.theme}${contained ? " contained" : ""}`}
      style={themeStyle(settings)}
    >
      <header className="pt-topbar">
        <span className="pt-icon-button pt-opening-slot" aria-hidden="true" />
        <div className="pt-title">
          <strong>{title}</strong>
        </div>
      </header>
      <Stage className="pt-stage">
        <div className="pt-book-area">{children}</div>
      </Stage>
      <footer className="pt-bottombar">
        <span className="pt-icon-button pt-opening-slot" aria-hidden="true" />
      </footer>
    </div>
  );
}

export function OpeningScreen({
  text,
  fraction = null,
  onCancel,
}: {
  text: string;
  fraction?: number | null;
  onCancel?(): void;
}) {
  const t = useT();
  return (
    <OpeningFrame title="Pageturn">
      <div className="pt-opening-status">
        <ProgressCard text={text} fraction={fraction} />
        {onCancel && (
          <button className="pt-button secondary" onClick={onCancel}>
            {t("export.cancel")}
          </button>
        )}
      </div>
    </OpeningFrame>
  );
}
