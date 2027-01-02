const LONGEST_STEP = 2;

export function repeatedLines(keys: (string | null)[]): number[][] {
  const groups: number[][] = [];
  const latest = new Map<string, number[]>();
  keys.forEach((key, page) => {
    if (key === null) return;
    const group = latest.get(key);
    if (group && page - group[group.length - 1]! <= LONGEST_STEP) return void group.push(page);
    const started = [page];
    latest.set(key, started);
    groups.push(started);
  });
  return groups.filter(({ length }) => length > 1);
}
