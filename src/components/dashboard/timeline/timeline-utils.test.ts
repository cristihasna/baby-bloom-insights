import { describe, expect, it } from 'vitest';
import { DaySummary } from '@/types/baby-log';
import { getWeekGroups, getWeekLabel } from './timeline-utils';

const birth = '2024-01-15';
const day = (date: string) => ({ date }) as DaySummary;

describe('getWeekLabel', () => {
  it('returns null without birth date or before birth', () => {
    expect(getWeekLabel('2024-01-20', null)).toBeNull();
    expect(getWeekLabel('2024-01-14', birth)).toBeNull();
  });

  it('uses plain week numbers before 6 months', () => {
    expect(getWeekLabel('2024-01-15', birth)).toBe('Week 1');
    expect(getWeekLabel('2024-01-22', birth)).toBe('Week 2');
    expect(getWeekLabel('2024-07-14', birth)).toBe('Week 26');
  });

  it('switches to month labels at exactly 6 months', () => {
    expect(getWeekLabel('2024-07-15', birth)).toBe('6m W1');
  });

  it('computes week within the month', () => {
    expect(getWeekLabel('2024-07-21', birth)).toBe('6m W1');
    expect(getWeekLabel('2024-07-22', birth)).toBe('6m W2');
    expect(getWeekLabel('2024-08-14', birth)).toBe('6m W5');
    expect(getWeekLabel('2024-08-15', birth)).toBe('7m W1');
    expect(getWeekLabel('2024-12-14', birth)).toBe('10m W5');
  });

  it('shows years and 0 months at 12 months', () => {
    expect(getWeekLabel('2025-01-15', birth)).toBe('1y 0m W1');
    expect(getWeekLabel('2025-01-29', birth)).toBe('1y 0m W3');
    expect(getWeekLabel('2026-01-15', birth)).toBe('2y 0m W1');
  });

  it('shows years and months at 14 months', () => {
    expect(getWeekLabel('2025-03-15', birth)).toBe('1y 2m W1');
    expect(getWeekLabel('2025-03-29', birth)).toBe('1y 2m W3');
  });
});

describe('getWeekGroups', () => {
  it('groups by 7-day blocks before 6 months', () => {
    const days = ['2024-01-15', '2024-01-21', '2024-01-22'].map(day);
    const groups = getWeekGroups(days, birth);
    expect(groups.map((g) => [g.weekLabel, g.count])).toEqual([['Week 1', 2], ['Week 2', 1]]);
  });

  it('resets groups at month boundaries from 6 months', () => {
    const days = ['2024-08-13', '2024-08-14', '2024-08-15', '2024-08-16'].map(day);
    const groups = getWeekGroups(days, birth);
    expect(groups.map((g) => [g.weekLabel, g.count, g.startIndex])).toEqual([
      ['6m W5', 2, 0],
      ['7m W1', 2, 2],
    ]);
  });

  it('handles a 1-day group at a boundary', () => {
    const days = ['2024-07-14', '2024-07-15', '2024-07-22'].map(day);
    const groups = getWeekGroups(days, birth);
    expect(groups.map((g) => [g.weekLabel, g.count])).toEqual([['Week 26', 1], ['6m W1', 1], ['6m W2', 1]]);
  });
});
