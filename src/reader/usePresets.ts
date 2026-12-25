import { useCallback } from "react";
import { storedPresets, type Preset } from "./presets.ts";
import { useStored } from "./useStored.ts";

const showStored = (_shown: Preset[], stored: Preset[]) => stored;

export function usePresets() {
  const [presets, changeStored] = useStored("pageturn-presets", storedPresets, showStored);
  const change = useCallback(
    (edit: (presets: Preset[]) => Preset[]) =>
      changeStored((_shown, stored) => {
        const next = edit(stored);
        return { stored: next, shown: next };
      }),
    [changeStored],
  );
  return [presets, change] as const;
}
