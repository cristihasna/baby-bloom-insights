import { describe, expect, it } from 'vitest';
import { buildWeightChartData } from './weight-chart';
import { splitDateRange } from './api';
import type { DaySummary } from '@/types/baby-log';

const day = (date: string, weight?: number | null) =>
  ({ date, weight: weight as number | undefined }) as DaySummary;

describe('buildWeightChartData', () => {
  const data = [
    day('2025-11-16', 3400),
    day('2026-01-10'),
    day('2026-03-01', 6000),
    day('2026-12-03', 10100),
    day('2026-06-01', null),
  ];

  it('keeps every weight measurement with a WHO reference', () => {
    const rows = buildWeightChartData(data, '2025-11-16');
    const weighted = rows.filter((r) => r.weight !== undefined);
    expect(weighted.map((r) => r.weight)).toEqual([3.4, 6, 10.1]);
    for (const r of weighted) {
      expect(r.referenceWeight).toBeDefined();
      expect(r.referenceLower).toBeLessThan(r.referenceWeight!);
      expect(r.referenceUpper).toBeGreaterThan(r.referenceWeight!);
    }
  });

  it('does not merge measurements dated before birth', () => {
    const rows = buildWeightChartData([day('2025-11-10', 3000), day('2025-11-12', 3100)], '2025-11-16');
    expect(rows.filter((r) => r.weight !== undefined)).toHaveLength(2);
  });

  it('plots weights without reference when birth date is missing', () => {
    const rows = buildWeightChartData(data, null);
    expect(rows).toHaveLength(3);
    expect(rows[0].referenceWeight).toBeUndefined();
  });
});

describe('splitDateRange', () => {
  it('splits ranges beyond the API limit into contiguous windows', () => {
    const w = splitDateRange('2025-11-16', '2026-12-03');
    expect(w[0].from).toBe('2025-11-16');
    expect(w[w.length - 1].to).toBe('2026-12-03');
    expect(w.length).toBe(2);
    expect(w[1].from).toBe('2026-09-12');
    expect(w[0].to).toBe('2026-09-11');
    expect(splitDateRange('2026-11-26', '2026-12-03')).toEqual([{ from: '2026-11-26', to: '2026-12-03' }]);
  });
});
