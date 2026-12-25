import type { ReactNode } from "react";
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
      <main className="pt-stage">
        <div className="pt-book-area">{children}</div>
      </main>
      <footer className="pt-bottombar">
        <span className="pt-icon-button pt-opening-slot" aria-hidden="true" />
      </footer>
    </div>
  );
}

export function OpeningScreen({ text, fraction = null }: { text: string; fraction?: number | null }) {
  return (
    <OpeningFrame title="Pageturn">
      <ProgressCard text={text} fraction={fraction} />
    </OpeningFrame>
  );
}
