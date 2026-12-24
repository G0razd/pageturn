const DEFINE_MAX_WORDS = 3;
const EXPLAIN_MAX_WORDS = 8;
const DEFINE_MAX_CHARS = 48;
const EXPLAIN_MAX_CHARS = 120;

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function lookupAvailability(text: string): { define: boolean; explain: boolean } {
  const words = wordCount(text);
  return {
    define: words >= 1 && words <= DEFINE_MAX_WORDS && text.length <= DEFINE_MAX_CHARS,
    explain: words >= 1 && words <= EXPLAIN_MAX_WORDS && text.length <= EXPLAIN_MAX_CHARS,
  };
}

export function lookupTerm(text: string): string {
  return text.replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, "");
}
