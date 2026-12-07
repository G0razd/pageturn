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

const MARKS = /\p{M}/gu;
const SPACE = /\s/u;
const SNIPPET = 48;

export function fold(input: string): Folded {
  let text = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let index = 0;
  for (const char of input) {
    const next = index + char.length;
    if (SPACE.test(char)) {
      if (text.length > 0 && !text.endsWith(" ")) {
        text += " ";
        starts.push(index);
        ends.push(next);
      }
    } else {
      for (const folded of char.normalize("NFD").replace(MARKS, "").toLowerCase()) {
        text += folded;
        starts.push(index);
        ends.push(next);
      }
    }
    index = next;
  }
  return { text, starts, ends };
}

const squash = (value: string) => value.replace(/\s+/g, " ");

export function findInText(unit: number, source: string, query: string, limit: number): SearchHit[] {
  const needle = fold(query.trim()).text;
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

export async function searchUnits(
  count: number,
  textOf: (unit: number) => string | Promise<string>,
  query: string,
  limit = 300,
): Promise<SearchHit[]> {
  const hits: SearchHit[] = [];
  for (let unit = 0; unit < count && hits.length < limit; unit++) {
    hits.push(...findInText(unit, await textOf(unit), query, limit - hits.length));
  }
  return hits;
}
