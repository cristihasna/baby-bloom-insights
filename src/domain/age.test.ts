import { describe, expect, it } from 'vitest';
import { ageOn, ageShort, ageText } from './age';
import { clock, dayNumber, duration } from './dates';
import { sleepRange, wakeRange, weightRange } from './references';

const birth = dayNumber('2024-01-15');
const on = (iso: string) => ageOn(dayNumber(iso), birth);

describe('age', () => {
  it('is unknown without a birth date or before birth', () => {
    expect(ageOn(birth, null)).toBeNull();
    expect(on('2024-01-14')).toBeNull();
    expect(ageText(null)).toBe('');
  });
  it.each([
    ['2024-01-15', '0m', 1], ['2024-01-22', '0m', 2], ['2024-07-15', '6m', 1], ['2024-07-22', '6m', 2],
    ['2024-08-14', '6m', 5], ['2024-08-15', '7m', 1], ['2024-12-14', '10m', 5], ['2025-01-15', '1y 0m', 1],
    ['2025-01-29', '1y 0m', 3], ['2025-03-29', '1y 2m', 3], ['2026-01-15', '2y 0m', 1],
  ])('on %s is %s week %i', (iso, short, week) => {
    const age = on(iso)!;
    expect([ageShort(age), age.week]).toEqual([short, week]);
  });
  it('reads as words', () => {
    expect(ageText(on('2024-01-20'))).toBe('0 months, week 1');
    expect(ageText(on('2025-01-15'))).toBe('1 year, week 1');
    expect(ageText(on('2025-02-15'))).toBe('1 year 1 month, week 1');
  });
  it('copes with a birth on the 31st', () => {
    const age = ageOn(dayNumber('2024-02-29'), dayNumber('2024-01-31'))!;
    expect(age.months).toBeGreaterThanOrEqual(0);
    expect(age.week).toBeGreaterThanOrEqual(1);
  });
});

describe('references', () => {
  it('interpolates WHO weights and holds the ends', () => {
    expect(weightRange(0).median).toBeCloseTo(3.3464);
    expect(weightRange(30.4375 * 6).median).toBeCloseTo(7.934);
    expect(weightRange(30.4375 * 6.5).median).toBeCloseTo((7.934 + 8.297) / 2);
    expect(weightRange(5000).upper).toBeCloseTo(14.66753);
    expect(weightRange(-10).lower).toBeCloseTo(2.603994);
  });
  it('steps ranges by age', () => {
    expect([sleepRange(90), sleepRange(91), sleepRange(366)]).toEqual([[840, 1020], [720, 960], [660, 840]]);
    expect([wakeRange(27), wakeRange(28), wakeRange(900)]).toEqual([[30, 60], [60, 90], [240, 360]]);
  });
});

it('shows unknown times as a dash', () => {
  expect([duration(null), duration(125.4), duration(5), clock(undefined), clock(1470), clock(-30)]).toEqual(['–', '2h 5m', '5m', '–', '00:30', '23:30']);
});
