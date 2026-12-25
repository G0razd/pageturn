type KeyOf = (item: unknown, index: number) => unknown;
type WithGroupBy = { groupBy?: unknown };

function mapGroupBy(items: Iterable<unknown>, keyOf: KeyOf): Map<unknown, unknown[]> {
  const groups = new Map<unknown, unknown[]>();
  let index = 0;
  for (const item of items) {
    const key = keyOf(item, index++);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

function objectGroupBy(items: Iterable<unknown>, keyOf: KeyOf): Record<string, unknown[]> {
  const groups = mapGroupBy(items, (item, index) => String(keyOf(item, index)));
  return Object.assign(Object.create(null), Object.fromEntries(groups));
}

export function defineGroupBy(objectType: object, mapType: object): void {
  (objectType as WithGroupBy).groupBy ??= objectGroupBy;
  (mapType as WithGroupBy).groupBy ??= mapGroupBy;
}
