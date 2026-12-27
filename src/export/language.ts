import { escapeHtml } from "./escape.ts";

export function knownLanguage(language: string | undefined): string | null {
  const tag = language?.trim() ?? "";
  return tag && !/^und(?:-|$)/i.test(tag) ? tag : null;
}

export function htmlTag(language: string | undefined): string {
  const known = knownLanguage(language);
  return known ? `<html lang="${escapeHtml(known)}">` : "<html>";
}
