export type TopbarAction =
  "toc" | "focus" | "fullscreen" | "view" | "export" | "fixText" | "share" | "settings";

export interface TopbarItem {
  key: string;
  pinned: boolean;
}

interface PluginButton {
  key: string;
  placement?: "start" | "end";
  pinned?: boolean;
}

const START: readonly TopbarAction[] = ["toc"];
const MIDDLE: readonly TopbarAction[] = ["focus", "fullscreen", "view", "export", "fixText"];
const END: readonly TopbarAction[] = ["share", "settings"];
const PINNED: readonly TopbarAction[] = ["toc", "settings"];

const NARROW_TOPBAR = 720;

export function topbarItems(
  hidden: readonly TopbarAction[],
  buttons: readonly PluginButton[] = [],
): TopbarItem[] {
  const core = (actions: readonly TopbarAction[]) =>
    actions
      .filter((action) => !hidden.includes(action))
      .map((action) => ({ key: action, pinned: PINNED.includes(action) }));
  const placed = (placement: "start" | "end") =>
    buttons
      .filter((button) => (button.placement ?? "end") === placement)
      .map(({ key, pinned = false }) => ({ key, pinned }));
  return [...core(START), ...placed("start"), ...core(MIDDLE), ...placed("end"), ...core(END)];
}

export function topbarLayout(
  width: number,
  items: readonly TopbarItem[],
): { inline: string[]; menu: string[] } {
  const keys = (list: readonly TopbarItem[]) => list.map((item) => item.key);
  if (width >= NARROW_TOPBAR) return { inline: keys(items), menu: [] };
  return {
    inline: keys(items.filter((item) => item.pinned)),
    menu: keys(items.filter((item) => !item.pinned)),
  };
}
