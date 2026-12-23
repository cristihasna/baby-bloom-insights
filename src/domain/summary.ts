import type { Day } from './day-model';
import { ageOn, monthLabel } from './age';
import { NONE, clock, dayMonth, duration, longDate, MONTHS, parts, weekdayShort } from './dates';
import { meanOf, sumOf } from './math';
import type { DayRange } from './range';

type Pick = (day: Day) => number | null | undefined;

export const count = (value: number) => value.toLocaleString('en-US');
export const oneDecimal = (value: number | null) => (value === null ? NONE : value.toFixed(1));
export const diaperCount = (d: Day) => d.wetOnly + d.dirtyOnly + d.both;
const nightShare: Pick = (d) => (d.sleep ? (d.nightTotal! / d.sleep) * 100 : null);

/** Days whose wakings were logged, or none if there are too few to say anything. */
export function wakingDays(range: DayRange): Day[] {
  const days = range.rows.filter((d) => d.wakeups !== null);
  return days.length >= Math.max(2, range.n * 0.15) ? days : [];
}

export function longestNight(rows: Day[]): Day | null {
  const nights = rows.filter((d) => d.night && d.up !== null);
  return nights.length ? nights.reduce((best, d) => (d.night!.longest.minutes > best.night!.longest.minutes ? d : best)) : null;
}

export interface Kpi {
  name: string;
  value: string;
  note: string;
}

/** `pending` is true while the days before the range are still loading. */
export function kpis(range: DayRange, pending: boolean): Kpi[] {
  const { rows, stats, before, n } = range;
  const span = n === 7 ? 'the 7 days before' : `the ${n} days before`;
  const compare = (pick: Pick, format: (v: number) => string, same: number, otherwise: string) => {
    if (n <= 100 && pending) return 'Loading earlier days to compare';
    const now = meanOf(stats, pick);
    const then = before && meanOf(before, pick);
    if (now === null || then === null) return otherwise;
    const change = now - then;
    if (Math.abs(change) < same) return `Same as ${span}`;
    return `${format(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than ${span}`;
  };
  const average = (pick: Pick) => meanOf(stats, pick);
  const longest = longestNight(rows);
  const waking = wakingDays(range);
  const share = average(nightShare);
  const apart = average((d) => d.feedGap);
  const napEach = average((d) => d.napAverage);

  return [
    { name: 'Average wake window', value: duration(average((d) => d.wake)), note: compare((d) => d.wake, duration, 3, 'Time between sleeps') },
    {
      name: 'Longest night',
      value: duration(longest?.night?.longest.minutes),
      note: longest ? `Night of ${weekdayShort(longest.night!.evening)} ${dayMonth(longest.night!.evening)}` : 'No nights logged in these dates',
    },
    {
      name: 'Feeds a day',
      value: oneDecimal(average((d) => d.feedCount)),
      note: compare((d) => d.feedCount, (v) => v.toFixed(1), 0.1, apart === null ? '' : `${duration(apart)} apart`),
    },
    { name: 'Sleep a day', value: duration(average((d) => d.sleep)), note: compare((d) => d.sleep, duration, 3, 'Night and naps together') },
    {
      name: 'Night wake-ups',
      value: waking.length ? oneDecimal(meanOf(waking, (d) => d.wakeups)) : NONE,
      note: waking.length ? `A night, on ${waking.length} logged nights` : 'Not logged in these dates',
    },
    { name: 'Diaper changes', value: count(sumOf(rows, diaperCount)), note: `${oneDecimal(average(diaperCount))} a day` },
    {
      name: 'Sleep that is at night',
      value: share === null ? NONE : `${Math.round(share)}%`,
      note:
        n > 100
          ? firstAndLast(range, nightShare, (v) => `${Math.round(v)}%`, (a) => `Was ${a} in the first month`)
          : compare(nightShare, (v) => `${Math.round(v)} points`, 1, 'The rest is naps'),
    },
    {
      name: 'Naps a day',
      value: oneDecimal(average((d) => d.napCount)),
      note: compare((d) => d.napCount, (v) => v.toFixed(1), 0.1, napEach === null ? '' : `${duration(napEach)} each`),
    },
  ];
}

/** How a metric moved between the first and last 30 days of a long range. */
export function firstAndLast(range: DayRange, pick: Pick, format: (v: number) => string, say: (first: string, last: string) => string): string {
  const first = meanOf(range.stats.slice(0, 30), pick);
  const last = meanOf(range.stats.slice(-30), pick);
  return first === null || last === null ? '' : say(format(first), format(last));
}

export const trend = (range: DayRange, pick: Pick, format: (v: number) => string) =>
  range.n > 100 ? firstAndLast(range, pick, format, (a, b) => `From ${a} in the first month to ${b} in the last.`) : '';

export interface DayRecord {
  name: string;
  value: string;
  when: string;
  num: number;
}

export function records(range: DayRange): DayRecord[] {
  const { rows, stats, n } = range;
  const year = (num: number) => (n > 100 ? ` ${parts(num).year}` : '');
  const out: DayRecord[] = [];
  const add = (name: string, days: Day[], pick: Pick, format: (v: number) => string, sign = 1, nightOf = false) => {
    const known = days.filter((d) => (pick(d) ?? null) !== null);
    if (!known.length) return;
    const best = known.reduce((a, b) => (sign * pick(b)! > sign * pick(a)! ? b : a));
    const date = nightOf ? best.num - 1 : best.num;
    out.push({ name, value: format(pick(best)!), when: `${nightOf ? 'Night of ' : ''}${longDate(date)}${year(date)}`, num: best.num });
  };
  const waking = wakingDays(range);
  add('Longest night', rows.filter((d) => d.up !== null), (d) => d.night?.longest.minutes, duration, 1, true);
  add('Longest stretch between wake-ups', waking, (d) => d.night!.longest.minutes, duration, 1, true);
  add('Longest nap', rows, (d) => d.napLongest, duration);
  add('Most sleep in a day', stats, (d) => d.sleep, duration);
  add('Least sleep in a day', stats, (d) => d.sleep, duration, -1);
  add('Longest time awake', rows, (d) => (d.gaps.length ? Math.max(...d.gaps) : null), duration);
  add('Most feeds in a day', rows, (d) => d.feedCount || null, count);
  add('Most diapers in a day', rows, (d) => diaperCount(d) || null, count);
  return out;
}

export interface NoteRow {
  day: string;
  time: string;
  text: string;
  num: number;
}

/** Newest first. */
export function notes(range: DayRange): NoteRow[] {
  return range.rows.toReversed().flatMap((d) =>
    d.notes.toReversed().map((note) => ({
      day: range.n > 14 ? dayMonth(d.num) : `${weekdayShort(d.num)} ${parts(d.num).date}`,
      time: clock(note.at),
      text: note.text,
      num: d.num,
    })),
  );
}

export interface MonthRow {
  label: string;
  cells: string[];
}

export const MONTH_COLUMNS = ['Sleep', 'Night', 'Naps', 'Awake', 'Wake-ups', 'Feeds', 'Diapers', 'Weight'];

/** Daily averages by month of age, or by calendar month without a birth date. Newest first. */
export function months(range: DayRange, birth: number | null): MonthRow[] {
  const groups = new Map<number, Day[]>();
  for (const day of range.rows) {
    const p = parts(day.num);
    const age = ageOn(day.num, birth);
    if (birth !== null && !age) continue;
    const key = age ? age.months : p.year * 12 + p.month;
    const list = groups.get(key);
    if (list) list.push(day);
    else groups.set(key, [day]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b - a)
    .map(([key, days]) => {
      const done = days.filter((d) => d.status === 'complete');
      const waking = days.filter((d) => d.wakeups !== null);
      const weight = days.findLast((d) => d.weight !== null)?.weight;
      return {
        label: birth === null ? `${MONTHS[key % 12].slice(0, 3)} ${Math.floor(key / 12)}` : monthLabel(key),
        cells: [
          duration(meanOf(done, (d) => d.sleep)),
          duration(meanOf(done, (d) => d.nightTotal)),
          oneDecimal(meanOf(done, (d) => d.napCount)),
          duration(meanOf(done, (d) => d.wake)),
          waking.length >= 5 ? oneDecimal(meanOf(waking, (d) => d.wakeups)) : NONE,
          oneDecimal(meanOf(done, (d) => d.feedCount)),
          oneDecimal(meanOf(done, diaperCount)),
          weight ? `${weight.toFixed(2)} kg` : NONE,
        ],
      };
    });
}

const against = (actual: number, usual: number) => {
  const difference = Math.round(actual - usual);
  const size = Math.abs(difference);
  if (size < 5) return 'on time';
  return `${size < 60 ? `${size} min` : duration(size)} ${difference > 0 ? 'later' : 'earlier'}`;
};

/** 'Up 20 min later, to bed on time (usual is 07:10 and 20:40)' */
export function usualText(day: Day): string {
  if (!day.usual) return 'Not enough days before this one to know the usual times.';
  const said = [day.up === null ? '' : `up ${against(day.up, day.usualUp)}`, day.bed === null ? '' : `to bed ${against(day.bed, day.usualBed)}`].filter(Boolean);
  const usual = `${clock(day.usualUp)} and ${clock(day.usualBed)}`;
  if (!said.length) return `Usually up at ${clock(day.usualUp)}, in bed at ${clock(day.usualBed)}`;
  const text = said.join(', ');
  return `${text[0].toUpperCase()}${text.slice(1)} (usual is ${usual})`;
}

/** Sleep of a day: a total once it is finished, otherwise what is logged so far. */
export function sleepText(day: Day): string {
  if (day.sleep !== null) return duration(day.sleep);
  const logged = day.nightLogged + day.napLogged;
  return logged ? duration(logged) : NONE;
}

