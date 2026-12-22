import { describe, expect, it } from 'vitest';
import type { DaySummary } from '@/types/baby-log';
import { apiDay, SETTINGS, syntheticLog } from '@/test/fixtures';
import { dayNumber } from './dates';
import { buildModel } from './day-model';

const D1 = '2025-01-10';
const D2 = '2025-01-11';
const D3 = '2025-01-12';
const model = (data: DaySummary[], today = '2025-02-01', settings = SETTINGS) => {
  const m = buildModel(data, settings, dayNumber(today));
  return (iso: string) => m.byNum(dayNumber(iso))!;
};
const at = (h: number, m = 0) => h * 60 + m;

describe('sleep across midnight', () => {
  const day = model([apiDay(D1, { sleeps: ['21:00-07:00'] }), apiDay(D2, { sleeps: ['12:00-13:00', '21:30-06:30'] }), apiDay(D3)]);

  it('splits it between the two days and keeps the source session', () => {
    expect(day(D1).nights.map((p) => [p.from, p.to])).toEqual([[at(21), 1440]]);
    expect(day(D2).nights.map((p) => [p.from, p.to])).toEqual([[0, at(7)], [at(21, 30), 1440]]);
    expect(day(D2).nights[0].session).toBe(day(D1).nights[0].session);
    expect(day(D2).nights[0].session.minutes).toBe(600);
  });

  it('derives up, bed, gaps and totals', () => {
    expect(day(D2)).toMatchObject({ up: at(7), bed: at(21, 30), sleep: 420 + 150 + 60, napCount: 1, gaps: [300, 510], firstGap: 300, lastGap: 510, wake: 405 });
  });

  it('leaves totals unknown when a night is missing, not short', () => {
    expect(day(D1)).toMatchObject({ up: null, sleep: null, nightTotal: null, nightLogged: 180 });
  });

  it('repairs an end stamped with the start date', () => {
    const data = apiDay(D1, { sleeps: ['21:00-07:00'] });
    data.naps[0].end = `${D1}T07:00:00`;
    expect(model([data])(D2).up).toBe(at(7));
  });

  it('keeps zero-length sessions at zero', () => {
    const data = apiDay(D1, { feeds: ['10:00-10:00'] });
    expect(model([data])(D1)).toMatchObject({ feedCount: 1, feedMinutes: 0 });
  });

  it('uses the logged length when the clocks changed during the night', () => {
    const data = apiDay('2025-10-25', { sleeps: ['21:00-07:00'] });
    data.naps[0].durationMinutes = 660;
    const d = model([data], '2025-11-20')('2025-10-26');
    expect(d.up).toBe(at(7));
    expect(d.night!.longest.minutes).toBe(660);
  });

  it('counts a feed across midnight once, on the day it starts', () => {
    const d = model([apiDay(D1, { feeds: ['23:50-00:10'] }), apiDay(D2)]);
    expect([d(D1).feedCount, d(D2).feedCount]).toEqual([1, 0]);
    expect(d(D2).feeds.map((p) => [p.from, p.to])).toEqual([[0, 10]]);
  });
});

describe('finding the night', () => {
  const night = (evening: string[], morning: string[], settings = SETTINGS) => {
    const d = model([apiDay(D1, { sleeps: evening }), apiDay(D2, { sleeps: morning })], '2025-02-01', settings);
    return { bed: d(D1).bed, up: d(D2).up, naps: [d(D1).napCount, d(D2).napCount], wakeups: d(D2).wakeups };
  };

  it('takes an 18:45 bedtime', () => {
    expect(night(['13:00-14:00', '18:45-23:00', '23:20-06:30'], [])).toEqual({ bed: at(18, 45), up: at(6, 30), naps: [1, 0], wakeups: 1 });
  });
  it('takes an early first stretch that ends before the night hours', () => {
    expect(night(['18:45-20:40', '21:10-06:30'], [])).toMatchObject({ bed: at(18, 45), naps: [0, 0], wakeups: 1 });
  });
  it('treats a 19:10 catnap as a nap', () => {
    expect(night(['19:10-19:40', '20:50-07:00'], [])).toMatchObject({ bed: at(20, 50), naps: [1, 0] });
    const early = { ...SETTINGS, nightStartHour: 19, nightEndHour: 7 };
    expect(night(['19:10-19:40', '20:50-07:00'], [], early)).toMatchObject({ bed: at(20, 50), naps: [1, 0] });
  });
  it('continues after a 05:30 waking when sleep resumes at 07:05', () => {
    expect(night(['21:00-05:30'], ['07:05-08:30', '12:00-13:00'])).toMatchObject({ up: at(8, 30), naps: [0, 1], wakeups: 1 });
  });
  it('keeps a morning nap apart', () => {
    expect(night(['21:00-06:00'], ['07:40-09:30'])).toMatchObject({ up: at(6), naps: [0, 1] });
  });
  it('handles a bedtime after midnight', () => {
    expect(night(['18:00-19:00'], ['00:30-07:30'])).toMatchObject({ bed: 1440 + 30, up: at(7, 30), naps: [1, 0] });
  });
  it('does not merge a newborn day of short wake windows into one night', () => {
    const d = night(['09:00-10:30', '11:15-12:45', '13:30-15:00', '15:45-17:00', '21:10-00:10'], ['00:50-04:00', '04:40-07:10', '08:00-09:30']);
    expect(d).toMatchObject({ bed: at(21, 10), naps: [4, 1], wakeups: 2 });
  });
  it('leaves wake-ups unknown when the night is one block', () => {
    expect(night(['21:00-07:00'], []).wakeups).toBeNull();
  });
});

describe('days that are not finished', () => {
  const yesterday = apiDay(D2, { sleeps: ['12:00-13:00'], feeds: ['20:20-20:30'] });
  const before = apiDay(D1, { sleeps: ['21:00-07:00'] });

  it('does not draw the current night as time awake', () => {
    const d = model([before, yesterday], D3);
    expect(d(D2)).toMatchObject({ status: 'partial', knownUntil: at(20, 30), bed: null, lastGap: null, sleep: null });
    expect(d(D3)).toMatchObject({ status: 'empty', knownUntil: 0 });
  });
  it('still knows that after a diaper change in the small hours', () => {
    const d = model([before, yesterday, apiDay(D3, { diapers: [['03:00', 'WET']] })], D3);
    expect(d(D2)).toMatchObject({ status: 'partial', knownUntil: at(20, 30) });
    expect(d(D3)).toMatchObject({ status: 'partial', knownUntil: 0, wetOnly: 1 });
  });
  it('knits today up to the last event', () => {
    const night = apiDay(D2, { sleeps: ['21:00-07:00'] });
    expect(model([night, apiDay(D3, { feeds: ['09:00-09:10'] })], D3)(D3)).toMatchObject({ status: 'partial', knownUntil: at(9, 10), up: at(7), bed: null });
  });
});

describe('sparse days', () => {
  it('fills holes with empty days', () => {
    const d = model([apiDay(D1, { feeds: ['10:00-10:10'] }), apiDay(D3, { feeds: ['10:00-10:10'] })]);
    expect(d(D2).status).toBe('empty');
  });
  it('returns null, not zero or infinity, without naps or with one feed', () => {
    const d = model([apiDay(D1, { feeds: ['10:00-10:10'] }), apiDay(D3, { feeds: ['10:00-10:10'] })])(D1);
    expect(d).toMatchObject({ napCount: 0, napAverage: null, napLongest: null, feedGap: null, wake: null });
  });
  it('returns an empty model without data', () => {
    expect(buildModel([apiDay(D1)], SETTINGS, dayNumber(D1)).days).toEqual([]);
  });
  it('converts weight to kilograms and ignores bad values', () => {
    const d = model([apiDay(D1, { weight: 9120 }), apiDay(D2, { weight: 0 })]);
    expect([d(D1).weight, d(D2)?.weight]).toEqual([9.12, null]);
  });
});

describe('usual night', () => {
  it('uses the Settings hours until three days are known, then the mean', () => {
    const dates = ['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-04', '2025-01-05', '2025-01-06'];
    const d = model(dates.map((date) => apiDay(date, { sleeps: ['20:00-06:00'] })));
    expect(d(dates[1])).toMatchObject({ usual: false, usualUp: at(8), usualBed: at(21) });
    expect(d(dates[5])).toMatchObject({ usual: true, usualUp: at(6), usualBed: at(20) });
  });
});

it('models a whole synthetic log sensibly', () => {
  const data = syntheticLog(SETTINGS.birthDate!, '2025-04-20');
  const { days } = buildModel(data, SETTINGS, dayNumber('2025-04-20'));
  const complete = days.filter((d) => d.status === 'complete').slice(1);
  expect(days).toHaveLength(407);
  expect(complete.length).toBeGreaterThan(400);
  for (const d of complete) {
    expect(d.sleep, d.iso).not.toBeNull();
    expect(d.sleep!, d.iso).toBeLessThan(1320);
    expect(d.napCount, d.iso).toBeLessThanOrEqual(6);
    expect(d.bed! - d.up!, d.iso).toBeGreaterThan(600);
  }
});
