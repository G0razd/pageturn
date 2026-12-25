import type { SettingsTab } from "./settingsTabs.ts";

const PATHS: Record<SettingsTab, string> = {
  theme:
    "M12 3a9 9 0 1 0 0 18c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a4 4 0 0 0 4-4C21 6.5 17 3 12 3zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01",
  text: "M4 18L9 6l5 12M5.8 14h6.4M15 18l3-7.5 3 7.5M15.8 16h4.4",
  spacing: "M4 5h16M4 19h16M12 8v8M9 10l3-3 3 3M9 14l3 3 3-3",
  page: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h4",
  presets: "M6 4h12v16l-6-4-6 4z",
  motion: "M5 12h10M11 7l5 5-5 5M19 6v12",
};

export function SettingsTabIcon({ tab }: { tab: SettingsTab }) {
  return (
    <svg className="pt-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[tab]} />
    </svg>
  );
}
