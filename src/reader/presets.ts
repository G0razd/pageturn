import { migrateSettings, type SavedSettings } from "./settings.ts";

const PRESET_KEYS = [
  "layout",
  "theme",
  "ownColors",
  "bookColors",
  "font",
  "scale",
  "lineHeight",
  "justify",
  "hyphenate",
  "paragraphSpacing",
  "wordSpacing",
  "marginX",
  "marginY",
  "pageWidth",
  "columnWidth",
  "spreadMode",
  "pageTurn",
  "parallax",
  "bookCase",
  "cleanTitles",
] as const satisfies readonly (keyof SavedSettings)[];

export type PresetSettings = Pick<SavedSettings, (typeof PRESET_KEYS)[number]>;

export interface Preset {
  id: string;
  name: string;
  settings: PresetSettings;
}

export const MAX_NAME = 40;

export const presetSettings = (saved: PresetSettings): PresetSettings =>
  ({
    ...Object.fromEntries(PRESET_KEYS.map((key) => [key, saved[key]])),
    ownColors: saved.theme === "own" ? saved.ownColors : null,
  }) as unknown as PresetSettings;

export const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME).trim();

function freeName(presets: readonly Preset[], name: string, id: string): string {
  const taken = new Set(
    presets.filter((preset) => preset.id !== id).map((preset) => preset.name.toLowerCase()),
  );
  let free = name;
  for (let number = 2; taken.has(free.toLowerCase()); number++) {
    const suffix = ` ${number}`;
    free = name.slice(0, MAX_NAME - suffix.length).trim() + suffix;
  }
  return free;
}

export function addPreset(
  presets: readonly Preset[],
  id: string,
  name: string,
  saved: PresetSettings,
): Preset[] {
  const clean = cleanName(name);
  if (!clean) return [...presets];
  return [...presets, { id, name: freeName(presets, clean, id), settings: presetSettings(saved) }];
}

export function renamePreset(presets: readonly Preset[], id: string, name: string): Preset[] {
  const clean = cleanName(name);
  return presets.map((preset) =>
    preset.id === id && clean ? { ...preset, name: freeName(presets, clean, id) } : preset,
  );
}

export const overwritePreset = (presets: readonly Preset[], id: string, saved: PresetSettings): Preset[] =>
  presets.map((preset) => (preset.id === id ? { ...preset, settings: presetSettings(saved) } : preset));

export const deletePreset = (presets: readonly Preset[], id: string): Preset[] =>
  presets.filter((preset) => preset.id !== id);

export function restorePreset(presets: readonly Preset[], preset: Preset, index: number): Preset[] {
  if (presets.some(({ id }) => id === preset.id)) return [...presets];
  return [...presets.slice(0, index), preset, ...presets.slice(index)];
}

export function applyPreset({ id, settings }: Preset): Partial<PresetSettings> & { preset: string } {
  const { ownColors, ...look } = settings;
  return { ...look, ...(ownColors && { ownColors }), preset: id };
}

export const presetChanged = (preset: Preset, saved: PresetSettings): boolean =>
  JSON.stringify(preset.settings) !== JSON.stringify(presetSettings(saved));

export function storedPresets(value: unknown): Preset[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.flatMap((entry: unknown) => {
    const { id, name, settings } = (entry ?? {}) as Record<string, unknown>;
    if (typeof id !== "string" || ids.has(id) || typeof name !== "string" || !cleanName(name)) return [];
    if (!settings || typeof settings !== "object") return [];
    ids.add(id);
    const stored = { ...settings, version: 2 };
    return [{ id, name: cleanName(name), settings: presetSettings(migrateSettings(stored)) }];
  });
}
