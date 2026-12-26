export interface Folded {
  text: string;
  starts: number[];
  ends: number[];
}

export interface SearchHit {
  unit: number;
  start: number;
  end: number;
  before: string;
  match: string;
  after: string;
}

const MARK = /\p{M}/u;
const UNTYPED = /[\p{M}\p{Default_Ignorable_Code_Point}]/gu;
const TYPED_AS: Record<string, string> = {
  "‘": "'",
  "’": "'",
  "‚": "'",
  "‛": "'",
  ʼ: "'",
  "“": '"',
  "”": '"',
  "„": '"',
  "‟": '"',
  ł: "l",
  đ: "d",
  ø: "o",
};
const SPACE = /\s/u;
const SNIPPET = 48;

export function fold(input: string): Folded {
  let text = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let index = 0;
  for (const char of input) {
    const next = index + char.length;
    const bare = char.normalize("NFD").replace(UNTYPED, "").toLowerCase();
    if (SPACE.test(bare)) {
      if (text.length > 0 && !text.endsWith(" ")) {
        text += " ";
        starts.push(index);
        ends.push(next);
      }
    } else if (bare) {
      const typed = TYPED_AS[bare] ?? bare;
      text += typed;
      for (let unit = 0; unit < typed.length; unit++) {
        starts.push(index);
        ends.push(next);
      }
    } else if (MARK.test(char) && ends.length > 0) {
      ends[ends.length - 1] = next;
    }
    index = next;
  }
  return { text, starts, ends };
}

const squash = (value: string) => value.replace(/\s+/g, " ");

export function findInText(unit: number, source: string, query: string, limit: number): SearchHit[] {
  const needle = fold(query).text.trim();
  if (!needle) return [];
  const folded = fold(source);
  const hits: SearchHit[] = [];
  let from = 0;
  while (hits.length < limit) {
    const at = folded.text.indexOf(needle, from);
    if (at < 0) break;
    const start = folded.starts[at]!;
    const end = folded.ends[at + needle.length - 1]!;
    const before = squash(source.slice(Math.max(0, start - SNIPPET), start)).trimStart();
    const after = squash(source.slice(end, end + SNIPPET)).trimEnd();
    hits.push({
      unit,
      start,
      end,
      before: (start > SNIPPET ? "…" : "") + before,
      match: squash(source.slice(start, end)),
      after: after + (end + SNIPPET < source.length ? "…" : ""),
    });
    from = at + needle.length;
  }
  return hits;
}

async function readable(textOf: (unit: number) => string | Promise<string>, unit: number) {
  try {
    return await textOf(unit);
  } catch {
    return "";
  }
}

export async function searchUnits(
  count: number,
  textOf: (unit: number) => string | Promise<string>,
  query: string,
  limit = 300,
): Promise<SearchHit[]> {
  const hits: SearchHit[] = [];
  for (let unit = 0; unit < count && hits.length < limit; unit++) {
    hits.push(...findInText(unit, await readable(textOf, unit), query, limit - hits.length));
  }
  return hits;
}
