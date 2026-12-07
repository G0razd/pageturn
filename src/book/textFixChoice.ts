const KEY = "pageturn-text-fix";

function loadAll(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, boolean>;
  } catch {
    return {};
  }
}

export function loadTextFixChoice(bookKey: string): boolean | null {
  return loadAll()[bookKey] ?? null;
}

export function saveTextFixChoice(bookKey: string, enabled: boolean) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadAll(), [bookKey]: enabled }));
  } catch {
    return;
  }
}
