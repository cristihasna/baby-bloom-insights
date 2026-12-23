import type { Settings } from '@/types/baby-log';
import { DAY } from './dates';
import { mean } from './math';

/** A logged span. `start` and `end` are absolute minutes, see dates.ts. */
export interface Session {
  start: number;
  end: number;
  /** As logged. Differs from end - start only when the clocks changed in between. */
  minutes: number;
  raw: string[];
}

export interface Night {
  /** Day number of the evening it began. It is shown on the next day, when the baby woke up. */
  evening: number;
  start: number;
  end: number;
  stretches: Session[];
  /** Minutes awake between consecutive stretches. */
  wakings: number[];
  longest: Session;
  averageStretch: number;
  averageWaking: number | null;
}

/** A sleep may still belong to the night if it is this close to the rest of it. */
const NEAR = 45;
/** Shorter evening sleeps than this, away from the rest of the night, are naps. */
const SHORT = 60;

export function nightWindow(evening: number, settings: Settings): [number, number] {
  const { nightStartHour: from, nightEndHour: to } = settings;
  const day = from > to ? evening : evening + 1;
  return [day * DAY + from * 60, (evening + 1) * DAY + to * 60];
}

/**
 * Finds the night that began on `evening` among sleeps sorted by start.
 *
 * The API's `isNightSleep` is a fixed 19:00-07:00 rule, so it calls an 18:45 bedtime a nap and a 19:10 catnap
 * a night. The Settings night hours decide instead:
 *  - a sleep belongs to the night if at least half of it, or an hour of it, lies inside those hours, except
 *    that one starting in the last hour of the night needs half;
 *  - a long sleep just before, or a sleep just after, joins it if the gap is short, also compared to the next;
 *  - a short sleep at the start with a longer gap after it is a late nap.
 */
export function findNight(sleeps: Session[], evening: number, settings: Settings): Session[] {
  const [from, to] = nightWindow(evening, settings);
  const inside = (s: Session) => Math.min(s.end, to) - Math.max(s.start, from);
  const belongs = (s: Session) => {
    const overlap = inside(s);
    if (overlap <= 0) return false;
    if (overlap >= (s.end - s.start) / 2) return true;
    return s.start < to - 60 && overlap >= 60;
  };

  let first = sleeps.findIndex(belongs);
  if (first < 0) return [];
  let last = first;
  for (let i = first + 1; i < sleeps.length && sleeps[i].start < to; i++) if (belongs(sleeps[i])) last = i;

  const gap = (i: number) => sleeps[i + 1].start - sleeps[i].end;
  const length = (i: number) => sleeps[i].end - sleeps[i].start;
  // A newborn naps all day with short gaps. Only a gap clearly shorter than the next one out is a night waking.
  // The newest sleep has no next one yet, so it is compared with the last gap before bedtime.
  const waking = (i: number, further: number) => gap(i) <= NEAR && (further < 0 || gap(i) < gap(further) * 0.75);
  while (first < last && length(first) <= SHORT && gap(first) >= NEAR && sleeps[first].start < from + 120) first++;
  // Two wakings in a row are alike, so look past a gap that may be one for the time awake before bed.
  const before = (i: number) => (i > 0 && gap(i) <= NEAR && gap(i - 1) >= 2 * NEAR ? i - 1 : i);
  while (first > 0 && waking(first - 1, before(first - 2)) && length(first - 1) >= SHORT && sleeps[first - 1].start >= from - 240) first--;
  while (last + 1 < sleeps.length && waking(last, last + 2 < sleeps.length ? last + 1 : first - 1) && sleeps[last + 1].start < to + 60) last++;
  return sleeps.slice(first, last + 1);
}

export function buildNight(evening: number, stretches: Session[]): Night {
  const wakings = stretches.slice(1).map((s, i) => s.start - stretches[i].end);
  return {
    evening,
    start: stretches[0].start,
    end: stretches[stretches.length - 1].end,
    stretches,
    wakings,
    longest: stretches.reduce((best, s) => (s.minutes > best.minutes ? s : best)),
    averageStretch: mean(stretches.map((s) => s.minutes)) ?? 0,
    averageWaking: mean(wakings),
  };
}

/**
 * Whether the wakings of a night were logged. A night in one block is treated as "not logged": the log can't
 * tell a baby who slept through from a parent who didn't write the wakings down. To count such nights as zero
 * wake-ups instead, return `night !== null`.
 */
export function hasWakings(night: Night | null): night is Night {
  return night !== null && night.wakings.length > 0;
}
