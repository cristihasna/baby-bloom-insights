import { clock, DAY, dayNumber, isoDate } from '@/domain/dates';
import { weightRange } from '@/domain/references';
import type { DaySummary, DiaperChangeType, FeedingSession, NapSession, Settings } from '@/types/baby-log';

/* Invented data only: this repository is public, so real logs must never be used here. */

export const SETTINGS: Settings = { birthDate: '2024-03-10', nightStartHour: 21, nightEndHour: 8 };

/** Minutes from a day's midnight (may exceed 1440) to the API's timestamp format. */
export const stamp = (date: string, minutes: number) =>
  `${isoDate(dayNumber(date) + Math.floor(minutes / DAY))}T${clock(minutes)}:00`;

const at = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

export interface Script {
  /** 'HH:MM-HH:MM'. An end before the start means the next day. */
  sleeps?: string[];
  feeds?: string[];
  diapers?: Array<[string, DiaperChangeType]>;
  notes?: Array<[string, string]>;
  weight?: number;
}

/** One API day, with each session listed under the day it starts, as the API does. */
export function apiDay(date: string, script: Script = {}): DaySummary {
  const span = (text: string) => {
    const [from, to] = text.split('-').map(at);
    const end = to < from ? to + DAY : to;
    return { from, session: { start: stamp(date, from), end: stamp(date, end), durationMinutes: end - from } };
  };
  const naps: NapSession[] = (script.sleeps ?? []).map((text) => {
    const { from, session } = span(text);
    return { ...session, isNightSleep: from >= at('19:00') || from < at('07:00'), rawMessages: [`start ${text}`, `stop ${text}`] };
  });
  const feedings: FeedingSession[] = (script.feeds ?? []).map((text) => ({ ...span(text).session, rawMessages: [`feed ${text}`] }));
  return {
    date,
    totalSleepTime24h: 0, totalNightSleepTime24h: 0, totalFeedingTime24h: 0, totalDaySleepTime: 0,
    wetDiaperChanges: 0, dirtyDiaperChanges: 0, mixedDiaperChanges: 0, totalDiaperChanges: 0,
    napSessions: naps.length, averageDaySleepDuration: 0, averageDayWakeDuration: 0, averageNightWakeDuration: 0,
    averageNightSleepDuration: 0, averageInBetweenFeedsDuration: 0, feedingSessions: feedings.length, totalNightWakeUps: 0,
    feedings, naps,
    comments: (script.notes ?? []).map(([time, message]) => ({ time: stamp(date, at(time)), message })),
    diaperChanges: (script.diapers ?? []).map(([time, type]) => ({ time: stamp(date, at(time)), type, rawMessage: `${time} ${type}` })),
    weight: script.weight,
  };
}

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MESSAGES = ['Short walk outside.', 'Fussy before the nap.', 'Tried carrots.', 'Woke up happy.', 'Extra cuddly today.'];

/**
 * A believable invented log from birth to `today`, which stops at `now` minutes into that day. Wakings are
 * logged for young babies and, later on, only on some nights.
 */
export function syntheticLog(birthDate: string, today: string, now = 15 * 60, seed = 7): DaySummary[] {
  const next = random(seed);
  const around = (value: number, by: number) => Math.round(value + (next() - 0.5) * 2 * by);
  const birth = dayNumber(birthDate);
  const total = dayNumber(today) - birth + 1;
  const limit = (total - 1) * DAY + now;
  const out: DaySummary[] = [];
  let up = around(430, 20);

  for (let i = 0; i < total; i++) {
    const date = isoDate(birth + i);
    const naps: NapSession[] = [];
    const feedings: FeedingSession[] = [];
    const past = (minute: number) => i * DAY + minute > limit;
    const sleep = (from: number, to: number, night: boolean) => {
      if (past(to)) return;
      const times = `${clock(from)} ${clock(to)}`;
      naps.push({ start: stamp(date, from), end: stamp(date, to), durationMinutes: to - from, isNightSleep: night, rawMessages: [`Asleep ${times}`, `Awake ${times}`] });
    };
    const feed = (from: number, length: number) => {
      if (past(from + length)) return;
      feedings.push({ start: stamp(date, from), end: stamp(date, from + length), durationMinutes: length, rawMessages: [`Feed ${clock(from)}`] });
    };

    const napCount = i < 60 ? 5 : i < 150 ? 4 : i < 240 ? 3 : i < 400 ? 2 : 1;
    const bed = around(i < 60 ? 1300 : 1265, 25);
    const napLength = i < 150 ? 60 : i < 240 ? 65 : 80;
    const gap = (bed - up - napCount * napLength) / (napCount + 1);
    feed(up + 12, around(i < 90 ? 22 : 11, 4));
    let cursor = up;
    for (let k = 0; k < napCount; k++) {
      const from = around(cursor + gap, 8);
      const to = from + around(napLength, 22);
      sleep(from, to, false);
      feed(to + around(15, 6), around(i < 90 ? 20 : 11, 4));
      cursor = to;
    }
    feed(bed - around(32, 6), around(i < 90 ? 20 : 11, 4));

    const wakeAt = DAY + around(i < 60 ? 440 : 470, 25);
    const wakings = i < 90 ? 3 : i < 200 ? 2 : next() < (i < 320 ? 0.6 : 0.12) ? 1 : 0;
    let from = bed;
    for (let k = 1; k <= wakings; k++) {
      const wake = around(bed + ((wakeAt - bed) * k) / (wakings + 1), 25);
      const back = wake + around(28, 10);
      sleep(from, wake, true);
      feed(wake + 2, Math.max(5, back - wake - 6));
      from = back;
    }
    sleep(from, wakeAt, true);

    const changes = i < 60 ? 9 : i < 200 ? 6 : 4;
    const diaperChanges = Array.from({ length: changes }, (_, k) => {
      const minute = around(up + ((bed - up) * (k + 0.5)) / changes, 20);
      const roll = next();
      const type: DiaperChangeType = roll < 0.6 ? 'WET' : roll < 0.8 ? 'WET_AND_DIRTY' : 'DIRTY';
      return { minute, type };
    }).filter((c) => !past(c.minute));
    const comments = next() < 0.4 ? [{ minute: around((up + bed) / 2, 200), message: MESSAGES[Math.floor(next() * MESSAGES.length)] }] : [];

    out.push({
      ...apiDay(date),
      naps, feedings, napSessions: naps.length, feedingSessions: feedings.length,
      diaperChanges: diaperChanges.map(({ minute, type }) => ({ time: stamp(date, minute), type, rawMessage: `Diaper ${type}` })),
      comments: comments.filter((c) => !past(c.minute)).map((c) => ({ time: stamp(date, c.minute), message: c.message })),
      weight: i > 5 && i % (i < 120 ? 9 : 24) === 0 ? Math.round(weightRange(i).median * 1000 * (0.96 + next() * 0.03)) : undefined,
    });
    up = wakeAt - DAY;
  }
  return out;
}
