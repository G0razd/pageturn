import type { ReactNode } from "react";
import { SettingsContext, useSettingsState, type SavedSettings } from "./settings.ts";

export function SettingsProvider({
  settings,
  onChange,
  children,
}: {
  settings?: Partial<SavedSettings>;
  onChange?(settings: SavedSettings): void;
  children: ReactNode;
}) {
  const state = useSettingsState(settings, onChange);
  return <SettingsContext.Provider value={state}>{children}</SettingsContext.Provider>;
}
