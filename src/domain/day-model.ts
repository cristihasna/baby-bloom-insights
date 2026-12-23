import type { DaySummary, DiaperChangeType, Settings } from '@/types/baby-log';
import { DAY, dayNumber, isoDate, parseStamp } from './dates';
import { maxOf, mean, sumOf } from './math';
import { buildNight, findNight, hasWakings, type Night, type Session } from './night';

/** The part of a session that falls on one day, in minutes from that day's midnight. */
export interface Piece {
  from: number;
  to: number;
  session: Session;
}

export interface DiaperEvent {
  at: number;
  wet: boolean;
  dirty: boolean;
  raw: string;
}

export interface NoteEvent {
  at: number;
  text: string;
}

export interface Day {
  num: number;
  iso: string;
  /**
   * partial: today, a day the log hasn't reached the end of, or one where nothing was logged but a weight, a
   * note or the end of the night before. empty: nothing logged. Only complete days count in averages.
   */
  status: 'complete' | 'partial' | 'empty';
  /** Minutes of this day the log covers. Later than this is unknown, not awake. */
  knownUntil: number;

  nights: Piece[];
  naps: Piece[];
  feeds: Piece[];
  diapers: DiaperEvent[];
  notes: NoteEvent[];
  /** Kilograms. */
  weight: number | null;

  /** The night that ended this morning, and the one that began this evening. */
  night: Night | null;
  nextNight: Night | null;
  /** Minutes from midnight. Bed can be past 1440. Null when not known. */
  up: number | null;
  bed: number | null;
  /** Usual times over the 30 days before. `usual` is false while the Settings hours stand in for them. */
  usualUp: number;
  usualBed: number;
  usual: boolean;

  /** Minutes logged so far, midnight to midnight. */
  nightLogged: number;
  napLogged: number;
  /** The same as totals. Null unless the whole day is known, so a missing night can't look like a short one. */
  nightTotal: number | null;
  napTotal: number | null;
  sleep: number | null;

  /** Time awake between sleeps, from waking up to bedtime. */
  gaps: number[];
  firstGap: number | null;
  lastGap: number | null;
  wake: number | null;

  napCount: number;
  napAverage: number | null;
  napLongest: number | null;

  /** Feeds and naps count once, on the day they start. */
  feedCount: number;
  nightFeeds: number;
  feedMinutes: number;
  feedGap: number | null;

  wetOnly: number;
  dirtyOnly: number;
  both: number;

  /** Null when the wakings of the night weren't logged. */
  wakeups: number | null;

  /** Changes when anything drawn for this day changes. */
  signature: string;
}

export interface Model {
  days: Day[];
  first: number;
  last: number;
  byNum(num: number): Day | undefined;
}

export const EMPTY_MODEL: Model = { days: [], first: 0, last: -1, byNum: () => undefined };

const USUAL_DAYS = 30;
const USUAL_MIN = 3;

function toSession(item: { start: string; end: string; durationMinutes: number; rawMessages?: string[] }): Session | null {
  const start = parseStamp(item.start);
  let end = parseStamp(item.end);
  if (start === null || end === null) return null;

  const logged = Number.isFinite(item.durationMinutes) && item.durationMinutes > 0 ? item.durationMinutes : null;
  if (end < start) {
    // Either stamped with the start's date although it ended after midnight, or the clocks went back meanwhile.
    const nextDay = end + DAY;
    end = logged !== null && Math.abs(nextDay - start - logged) > 90 ? start + logged : nextDay;
  }
  const span = end - start;
  const minutes = logged !== null && Math.abs(logged - span) === 60 ? logged : span;
  return { start, end, minutes, raw: item.rawMessages ?? [] };
}

/** Sorted and without duplicates. With `merge`, overlapping sessions become one: the same sleep logged twice. */
function tidy(sessions: Array<Session | null>, merge: boolean): Session[] {
  const sorted = sessions.filter((s): s is Session => s !== null).sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Session[] = [];
  for (const s of sorted) {
    const previous = out[out.length - 1];
    if (previous && s.start === previous.start && s.end === previous.end) continue;
    if (merge && previous && s.start < previous.end) {
      if (s.end <= previous.end) continue;
      const minutes = previous.minutes + s.end - previous.end;
      out[out.length - 1] = { start: previous.start, end: s.end, minutes, raw: [...previous.raw, ...s.raw] };
      continue;
    }
    out.push(s);
  }
  return out;
}

/** Cuts sessions at midnight and files the pieces under their days. */
function slice(sessions: Session[]): Map<number, Piece[]> {
  const map = new Map<number, Piece[]>();
  for (const session of sessions) {
    const lastDay = Math.floor((session.end > session.start ? session.end - 1 : session.end) / DAY);
    for (let num = Math.floor(session.start / DAY); num <= lastDay; num++) {
      const piece = {
        from: Math.max(0, session.start - num * DAY),
        to: Math.min(DAY, session.end - num * DAY),
        session,
      };
      const list = map.get(num);
      if (list) list.push(piece);
      else map.set(num, [piece]);
    }
  }
  return map;
}

const WET: Record<DiaperChangeType, boolean> = { WET: true, DIRTY: false, WET_AND_DIRTY: true };
const DIRTY: Record<DiaperChangeType, boolean> = { WET: false, DIRTY: true, WET_AND_DIRTY: true };

/** Turns the API's days into one calendar without holes, from the first logged day to `today`. */
export function buildModel(data: DaySummary[], settings: Settings, today: number): Model {
  const sleeps = tidy(data.flatMap((d) => d.naps.map(toSession)), true);
  const feeds = tidy(data.flatMap((d) => d.feedings.map(toSession)), false);

  const diapers = new Map<number, DiaperEvent[]>();
  const notes = new Map<number, NoteEvent[]>();
  const weights = new Map<number, number>();
  const file = <T>(map: Map<number, T[]>, num: number, item: T) => {
    const list = map.get(num);
    if (list) list.push(item);
    else map.set(num, [item]);
  };

  let known = -Infinity;
  for (const d of data) {
    for (const change of d.diaperChanges) {
      const at = parseStamp(change.time);
      if (at === null) continue;
      known = Math.max(known, at);
      const num = Math.floor(at / DAY);
      file(diapers, num, { at: at - num * DAY, wet: WET[change.type], dirty: DIRTY[change.type], raw: change.rawMessage });
    }
    for (const comment of d.comments) {
      const at = parseStamp(comment.time);
      if (at === null) continue;
      known = Math.max(known, at);
      const num = Math.floor(at / DAY);
      file(notes, num, { at: at - num * DAY, text: comment.message });
    }
    if (typeof d.weight === 'number' && Number.isFinite(d.weight) && d.weight > 0) {
      weights.set(dayNumber(d.date), d.weight / 1000);
    }
  }
  for (const s of [...sleeps, ...feeds]) known = Math.max(known, s.end);

  const used = [
    ...sleeps.map((s) => Math.floor(s.start / DAY)),
    ...feeds.map((s) => Math.floor(s.start / DAY)),
    ...diapers.keys(), ...notes.keys(), ...weights.keys(),
  ];
  if (!used.length) return EMPTY_MODEL;
  const first = used.reduce((a, b) => Math.min(a, b));
  const last = Math.max(today, first);

  // Nights, each keyed by its evening. A sleep belongs to at most one of them.
  const nights = new Map<number, Night>();
  const nightSleeps = new Set<Session>();
  let cursor = 0;
  for (let evening = first - 1; evening <= last; evening++) {
    while (cursor < sleeps.length && (nightSleeps.has(sleeps[cursor]) || sleeps[cursor].end <= evening * DAY)) cursor++;
    let stop = cursor;
    while (stop < sleeps.length && sleeps[stop].start < (evening + 2) * DAY) stop++;
    const found = findNight(sleeps.slice(cursor, stop), evening, settings);
    if (!found.length) continue;
    nights.set(evening, buildNight(evening, found));
    found.forEach((s) => nightSleeps.add(s));
  }

  const nightPieces = slice(sleeps.filter((s) => nightSleeps.has(s)));
  const napPieces = slice(sleeps.filter((s) => !nightSleeps.has(s)));
  const feedPieces = slice(feeds);
  const byTime = (a: { at: number }, b: { at: number }) => a.at - b.at;

  const windowUp = settings.nightEndHour * 60;
  // A night that starts at 00:30 is late in the evening before.
  const windowBed = settings.nightStartHour * 60 + (settings.nightStartHour < 12 ? DAY : 0);

  const days: Day[] = [];
  for (let num = first; num <= last; num++) {
    const start = num * DAY;
    const day = {
      nights: nightPieces.get(num) ?? [],
      naps: napPieces.get(num) ?? [],
      feeds: feedPieces.get(num) ?? [],
      diapers: (diapers.get(num) ?? []).sort(byTime),
      notes: (notes.get(num) ?? []).sort(byTime),
    };
    const weight = weights.get(num) ?? null;
    const isEmpty = !weight && Object.values(day).every((list) => list.length === 0);
    const night = nights.get(num - 1) ?? null;
    const nextNight = nights.get(num) ?? null;
    const naps = day.naps.filter((p) => p.session.start >= start);
    const started = day.feeds.filter((p) => p.session.start >= start);
    const active = naps.length > 0 || started.length > 0 || day.diapers.length > 0 || nextNight !== null;

    let knownUntil = isEmpty ? 0 : Math.max(0, Math.min(DAY, known - start));
    // The API only returns sleeps that have ended, so during the night the current one is missing. Without
    // this, yesterday evening and this morning would be drawn as time awake.
    const unfinished = num === today - 1 && (!nextNight || nextNight.end <= start + DAY);
    if (unfinished || (num < today && !active)) {
      const spans = [...day.nights, ...day.naps, ...day.feeds].map((p) => p.to);
      const moments = [...day.diapers, ...day.notes].map((e) => e.at);
      knownUntil = Math.min(knownUntil, Math.max(0, ...spans, ...moments));
    }
    if (num === today && (!night || night.end <= start)) knownUntil = 0;
    const status = isEmpty ? 'empty' : num >= today || knownUntil < DAY || !active ? 'partial' : 'complete';

    // A night whose last logged stretch ended before midnight hasn't had its morning logged.
    // Well before the end of today's night, going by Settings or by this baby's own mornings, the last waking may
    // not be the morning yet.
    const ups = days.slice(-USUAL_DAYS).flatMap((d) => (d.up === null ? [] : [d.up]));
    const early = Math.min(windowUp - 120, ups.length >= USUAL_MIN ? mean(ups)! - 60 : Infinity);
    const asleep = num === today && night !== null && !naps.length && known < start + windowUp && night.end < start + early;
    const up = night && night.end > start && !asleep ? night.end - start : null;
    const bed = nextNight ? nextNight.start - start : null;

    const edges: Array<[number | null, number | null]> = [];
    let from = up;
    for (const nap of naps) {
      edges.push([from, nap.from]);
      from = nap.session.end - start;
    }
    edges.push([from, bed]);
    const span = ([a, b]: [number | null, number | null]) => (a !== null && b !== null && b > a ? b - a : null);
    const spans = edges.map(span);
    const gaps = spans.filter((g): g is number => g !== null);

    const nightLogged = sumOf(day.nights, (p) => p.to - p.from);
    const napLogged = sumOf(day.naps, (p) => p.to - p.from);
    const whole = status === 'complete' && up !== null && bed !== null;

    days.push({
      num, iso: isoDate(num), status, knownUntil, ...day, weight, night, nextNight, up, bed,
      usualUp: 0, usualBed: 0, usual: false,
      nightLogged, napLogged,
      nightTotal: whole ? nightLogged : null,
      napTotal: status === 'complete' ? napLogged : null,
      sleep: whole ? nightLogged + napLogged : null,
      gaps, firstGap: spans[0], lastGap: bed === null ? null : spans[spans.length - 1], wake: mean(gaps),
      napCount: naps.length,
      napAverage: mean(naps.map((p) => p.session.minutes)),
      napLongest: maxOf(naps, (p) => p.session.minutes),
      feedCount: started.length,
      nightFeeds: started.filter((p) => p.from < (up ?? windowUp) || p.from >= (bed ?? windowBed)).length,
      feedMinutes: sumOf(started, (p) => p.session.minutes),
      feedGap: mean(started.slice(1).map((p, i) => p.from - started[i].from)),
      wetOnly: day.diapers.filter((d) => d.wet && !d.dirty).length,
      dirtyOnly: day.diapers.filter((d) => d.dirty && !d.wet).length,
      both: day.diapers.filter((d) => d.wet && d.dirty).length,
      wakeups: hasWakings(night) && up !== null ? night.wakings.length : null,
      signature: '',
    });
  }

  // Usual night: the mean of the 30 days before. The Settings hours stand in until 3 of them are known.
  days.forEach((day, i) => {
    const before = days.slice(Math.max(0, i - USUAL_DAYS), i);
    const ups = before.flatMap((d) => (d.up === null ? [] : [d.up]));
    const beds = before.flatMap((d) => (d.bed === null ? [] : [d.bed]));
    day.usual = ups.length >= USUAL_MIN && beds.length >= USUAL_MIN;
    day.usualUp = day.usual ? mean(ups)! : windowUp;
    day.usualBed = day.usual ? mean(beds)! : windowBed;
    const spans = (list: Piece[]) => list.map((p) => `${p.from}-${p.to}`).join();
    day.signature = [
      day.num, day.status, day.knownUntil, spans(day.nights), spans(day.naps), spans(day.feeds),
      day.diapers.map((d) => `${d.at}${d.wet ? 'w' : ''}${d.dirty ? 'd' : ''}`).join(),
      day.notes.map((n) => n.at).join(), day.weight ?? '',
    ].join('|');
  });

  return { days, first, last, byNum: (num) => days[num - first] };
}
