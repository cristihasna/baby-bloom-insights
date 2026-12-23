import { describe, expect, it } from 'vitest';
import { buildSections } from '@/features/dashboard/chart-specs';
import { apiDay, SETTINGS, syntheticLog } from '@/test/fixtures';
import type { DaySummary } from '@/types/baby-log';
import { blanketSpec } from './blanket';
import { dayNumber } from './dates';
import { buildModel } from './day-model';
import { eventAt, eventsOf } from './events';
import { selectRange, type RangeChoice } from './range';
import { kpis, months, records } from './summary';

const TODAY = '2025-04-20';
const today = dayNumber(TODAY);
const birth = dayNumber(SETTINGS.birthDate!);
const make = (data: DaySummary[], choice: RangeChoice = { preset: 'week' }, on = today) => {
  const model = buildModel(data, SETTINGS, on);
  return { model, range: selectRange(model, choice, on) };
};
const log = syntheticLog(SETTINGS.birthDate!, TODAY);
const PRESETS = ['week', '2weeks', 'month', '3months', 'all'] as const;

describe.each(PRESETS)('%s', (preset) => {
  const { model, range } = make(log, { preset });
  it.each([birth, null])('has no broken text with birth %s', (born) => {
    const sections = buildSections(range, model, born, false);
    const text = JSON.stringify([kpis(range, false), records(range), months(range, born), sections, sections.flatMap((s) => s.charts.flatMap((c) => ('still' in c ? [] : range.rows.map((d) => c.readings(d)))))]);
    expect(text).not.toMatch(/NaN|Infinity|undefined|\bnull (h|m|min|kg|g)\b/);
    if (born === null) expect(text).not.toMatch(/WHO|gold band/);
  });
  it.each([364, 900])('fits the blanket at %i px', (width) => {
    const spec = blanketSpec(range, {}, width, birth);
    expect(spec.rows[0].num).toBe(today);
    expect(spec.bindings.at(-1)!.to).toBe(range.n - 1);
    expect(spec.height).toBeCloseTo(range.n * spec.base + spec.open - spec.base + 2 * spec.tails.reduce((a, b) => a + b, 0));
  });
});

it('leaves today out of averages but not out of totals', () => {
  const days = ['2025-04-17', '2025-04-18', '2025-04-19'].map((d) => apiDay(d, { sleeps: ['21:00-07:00'], feeds: ['08:00-08:10', '12:00-12:10'], diapers: [['09:00', 'WET']] }));
  const { range } = make([...days, apiDay(TODAY, { feeds: ['08:00-08:10'], diapers: [['09:00', 'WET']] })]);
  const value = (name: string) => kpis(range, false).find((k) => k.name === name)!.value;
  expect(value('Feeds a day')).toBe('2.0');
  expect(value('Diaper changes')).toBe('4');
});

it('says when weight went down, and draws the loss below zero', () => {
  const { model, range } = make([apiDay('2025-03-01', { weight: 9000 }), apiDay('2025-03-15', { weight: 8800 }), apiDay('2025-04-15', { weight: 9100 })], { preset: '3months' });
  const early = selectRange(model, { preset: 'custom', from: dayNumber('2025-03-01'), to: dayNumber('2025-03-20') }, today);
  const chart = (r: typeof range, id: string) => buildSections(r, model, birth, false).flatMap((s) => s.charts).find((c) => c.id === id)!;
  expect(chart(early, 'weight').text).toContain('Down 200 g');
  expect(chart(range, 'gain').spec!.min).toBeLessThan(0);
});

it('keeps the weight gain axis readable after a big jump', () => {
  const { model, range } = make([apiDay('2025-02-01', { feeds: ['10:00-10:10'] }), apiDay('2025-04-01', { weight: 10200 }), apiDay('2025-04-02', { weight: 10550 }), apiDay('2025-04-12', { weight: 10300 })], { preset: '3months' });
  const gain = buildSections(range, model, birth, false).flatMap((s) => s.charts).find((c) => c.id === 'gain')!;
  expect(gain.spec!.ticks.length).toBeLessThanOrEqual(7);
});

it('survives an empty range', () => {
  const { model, range } = make([]);
  expect(range.n).toBe(0);
  expect(buildSections(range, model, birth, false)).toEqual([]);
  expect(records(range)).toEqual([]);
});

describe('events', () => {
  const { model } = make([
    apiDay('2025-04-14', { sleeps: ['21:00-07:00'] }),
    apiDay('2025-04-15', { sleeps: ['12:00-13:00', '21:00-07:00'], feeds: ['12:30-12:40'], diapers: [['09:00', 'WET_AND_DIRTY']], notes: [['15:00', 'Hello']] }),
    apiDay('2025-04-16', { sleeps: ['21:00-07:00'] }),
  ]);
  const day = model.byNum(dayNumber('2025-04-15'))!;
  it('lists them in order, with real times across midnight', () => {
    expect(eventsOf(day).map((e) => `${e.time} ${e.name} ${e.detail}`.trim())).toEqual([
      '00:00 Night sleep 10h 0m', '09:00 Diaper wet and dirty', '12:00 Nap 1h 0m', '12:30 Feed 10 min', '15:00 Note', '21:00 Night sleep 10h 0m',
    ]);
    expect(eventsOf(day)[0].when).toBe('21:00 to 07:00');
  });
  it('gives events of one kind in the same minute their own keys', () => {
    const twice = make([apiDay('2025-04-15', { notes: [['10:00', 'One'], ['10:00', 'Two']], diapers: [['10:00', 'WET'], ['10:00', 'WET_AND_DIRTY']] })]).model.byNum(dayNumber('2025-04-15'))!;
    expect(new Set(eventsOf(twice).map((e) => e.key)).size).toBe(4);
  });
  it('prefers short events over the sleep around them', () => {
    expect(eventAt(day, 755, 9)?.name).toBe('Feed');
    expect(eventAt(day, 725, 9)?.name).toBe('Nap');
    expect(eventAt(day, 600, 9)).toMatchObject({ name: 'Awake', from: 420, to: 720 });
    expect(eventAt(day, 1200, 9)?.messages).toEqual(['Last stretch before bed']);
  });
});
