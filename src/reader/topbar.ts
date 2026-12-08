export type TopbarAction =
  "toc" | "search" | "focus" | "fullscreen" | "view" | "export" | "fixText" | "share" | "settings";

export const TOPBAR_ACTIONS: readonly TopbarAction[] = [
  "toc",
  "search",
  "focus",
  "fullscreen",
  "view",
  "export",
  "fixText",
  "share",
  "settings",
];

const NARROW_TOPBAR = 720;
const ALWAYS_INLINE: readonly TopbarAction[] = ["toc", "search", "settings"];

export function topbarActions(
  width: number,
  available: readonly TopbarAction[],
): { inline: TopbarAction[]; menu: TopbarAction[] } {
  if (width >= NARROW_TOPBAR) return { inline: [...available], menu: [] };
  return {
    inline: available.filter((action) => ALWAYS_INLINE.includes(action)),
    menu: available.filter((action) => !ALWAYS_INLINE.includes(action)),
  };
}
