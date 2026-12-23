type Maybe = number | null | undefined;

const known = (values: Maybe[]) => values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

/** Mean of the known values, or null if there are none. An empty list is "unknown", never 0. */
export function mean(values: Maybe[]): number | null {
  const list = known(values);
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : null;
}

export const meanOf = <T>(items: T[], pick: (item: T) => Maybe) => mean(items.map(pick));

export function maxOf<T>(items: T[], pick: (item: T) => Maybe): number | null {
  const list = known(items.map(pick));
  return list.length ? Math.max(...list) : null;
}

export function minOf<T>(items: T[], pick: (item: T) => Maybe): number | null {
  const list = known(items.map(pick));
  return list.length ? Math.min(...list) : null;
}

export const sumOf = <T>(items: T[], pick: (item: T) => Maybe) => known(items.map(pick)).reduce((a, b) => a + b, 0);

/** Standard deviation of the known values. */
export function spreadOf<T>(items: T[], pick: (item: T) => Maybe): number | null {
  const m = meanOf(items, pick);
  if (m === null) return null;
  const variance = meanOf(items, (item) => {
    const v = pick(item);
    return v === null || v === undefined ? null : (v - m) ** 2;
  });
  return variance === null ? null : Math.sqrt(variance);
}
