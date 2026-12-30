const CARRIED_SETTINGS = [
  "pageturn-settings",
  "pageturn-presets",
  "pageturn-print",
  "pageturn-shelf",
  "pageturn-locale",
  "pageturn-text-fix",
  "pageturn-free-books-languages",
  "pageturn-free-books-hidden",
];

export function readSettings(storage: Pick<Storage, "getItem">): Record<string, string> {
  const found: Record<string, string> = {};
  for (const key of CARRIED_SETTINGS) {
    const value = storage.getItem(key);
    if (value !== null) found[key] = value;
  }
  return found;
}

export function writeSettings(storage: Pick<Storage, "setItem">, settings: Record<string, string>) {
  for (const key of CARRIED_SETTINGS) {
    const value = settings[key];
    if (typeof value === "string") storage.setItem(key, value);
  }
}
