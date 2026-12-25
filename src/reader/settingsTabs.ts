import type { MessageKey } from "../i18n/messages/en.ts";
import { isLayoutKey } from "./layoutMode.ts";
import type { ReaderSettings, SavedSettings } from "./settings.ts";

export type SettingsTab = "theme" | "text" | "spacing" | "page" | "motion" | "presets";

export type SettingKey = Exclude<keyof ReaderSettings, "view" | "ownColors" | "preset">;

export interface TabContext {
  reflow: boolean;
  view: ReaderSettings["view"];
}

export const TAB_LABELS: Record<SettingsTab, MessageKey> = {
  theme: "tab.theme",
  text: "tab.text",
  spacing: "tab.spacing",
  page: "tab.page",
  motion: "tab.motion",
  presets: "tab.presets",
};

const TAB_ORDER: SettingsTab[] = ["theme", "text", "spacing", "page", "motion", "presets"];

export function tabSettings(tab: SettingsTab, { reflow, view }: TabContext): SettingKey[] {
  const book = view === "book";
  switch (tab) {
    case "theme":
      return [
        ...(reflow ? (["layout"] as const) : []),
        "theme",
        ...(book ? (["bookCase", "parallax"] as const) : []),
        ...(reflow ? (["bookColors"] as const) : []),
        "cleanTitles",
      ];
    case "text":
      return reflow ? ["font", "lineHeight", "justify", "hyphenate"] : [];
    case "spacing":
      return reflow ? ["paragraphSpacing", "wordSpacing", "marginX", "marginY"] : [];
    case "page":
      return book ? ["pageWidth", "spreadMode"] : ["columnWidth"];
    case "motion":
      return book ? ["pageTurn", "performance"] : ["performance"];
    case "presets":
      return [];
  }
}

export const pinnedSettings = ({ reflow }: TabContext): SettingKey[] => (reflow ? ["scale"] : []);

export const visibleTabs = (context: TabContext): SettingsTab[] =>
  TAB_ORDER.filter((tab) => tab === "presets" || tabSettings(tab, context).length > 0);

export const resolveTab = <Tab extends string>(stored: unknown, visible: Tab[]): Tab | undefined =>
  visible.find((tab) => tab === stored) ?? visible[0];

export function tabResetPatch(
  tab: SettingsTab,
  context: TabContext,
  defaults: SavedSettings,
  layout: ReaderSettings["layout"],
): Partial<SavedSettings> {
  const keys = [...(tab === "text" ? pinnedSettings(context) : []), ...tabSettings(tab, context)].filter(
    (key) => !context.reflow || layout === "custom" || !isLayoutKey(key),
  );
  return Object.fromEntries(keys.map((key) => [key, defaults[key]]));
}

export const isSettingsTab = (tab: string): tab is SettingsTab => tab in TAB_LABELS;

export const stepTab = <Tab extends string>(visible: Tab[], current: Tab, step: number): Tab =>
  visible[(visible.indexOf(current) + step + visible.length) % visible.length] ?? current;
