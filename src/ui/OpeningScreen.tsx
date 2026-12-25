import { ProgressCard } from "../reader/LayoutProgress.tsx";
import { themeStyle, useSettings } from "../reader/settings.ts";

export function OpeningScreen({ text, fraction = null }: { text: string; fraction?: number | null }) {
  const [settings] = useSettings();
  return (
    <div className={`pt-reader pt-opening theme-${settings.theme}`} style={themeStyle(settings)}>
      <header className="pt-topbar">
        <span className="pt-icon-button pt-opening-slot" aria-hidden="true" />
        <div className="pt-title">
          <strong>Pageturn</strong>
        </div>
      </header>
      <main className="pt-stage">
        <div className="pt-book-area">
          <ProgressCard text={text} fraction={fraction} />
        </div>
      </main>
      <footer className="pt-bottombar">
        <span className="pt-icon-button pt-opening-slot" aria-hidden="true" />
      </footer>
    </div>
  );
}
