import type { Yarn } from '@/knit/palette';
import { DAY, clock, duration } from './dates';
import type { Day } from './day-model';

export interface DayEvent {
  /** Identifies the event within its day. */
  key: string;
  yarn: Yarn;
  /** Where it is on this day, in minutes from midnight. */
  from: number;
  to: number;
  time: string;
  name: string;
  detail: string;
  /** Real start and end, which may be on another day. */
  when: string;
  messages: string[];
}

const cache = new WeakMap<Day, DayEvent[]>();

/** Everything logged on a day, in order. A sleep across midnight is on both days, with its full length. */
export function eventsOf(day: Day): DayEvent[] {
  const cached = cache.get(day);
  if (cached) return cached;
  const events: DayEvent[] = [];
  const add = (event: Omit<DayEvent, 'key' | 'time'>) =>
    events.push({ ...event, key: `${event.yarn}@${event.from}`, time: clock(event.from) });
  const between = (a: number, b: number) => `${clock(a)} to ${clock(b)}`;

  for (const { from, to, session } of day.nights) {
    add({ yarn: 'night', from, to, name: 'Night sleep', detail: duration(session.minutes), when: between(session.start, session.end), messages: session.raw });
  }
  for (const { from, to, session } of day.naps) {
    add({ yarn: 'nap', from, to, name: 'Nap', detail: duration(session.minutes), when: between(session.start, session.end), messages: session.raw });
  }
  for (const { from, to, session } of day.feeds) {
    add({ yarn: 'feed', from, to, name: 'Feed', detail: `${session.minutes} min`, when: between(session.start, session.end), messages: session.raw });
  }
  for (const { at, wet, dirty, raw } of day.diapers) {
    const detail = wet && dirty ? 'wet and dirty' : wet ? 'wet' : 'dirty';
    add({ yarn: wet ? 'wet' : 'dirty', from: at, to: at, name: 'Diaper', detail, when: clock(at), messages: raw ? [raw] : [] });
  }
  for (const { at, text } of day.notes) {
    add({ yarn: 'note', from: at, to: at, name: 'Note', detail: '', when: clock(at), messages: [text] });
  }
  events.sort((a, b) => a.from - b.from || b.to - a.to);
  // Two events of one kind can share a minute.
  const seen = new Map<string, number>();
  for (const event of events) {
    const times = seen.get(event.key) ?? 0;
    seen.set(event.key, times + 1);
    if (times) event.key += `#${times}`;
  }
  cache.set(day, events);
  return events;
}

/** What was happening at a minute: a feed, diaper or note within reach, else the sleep or time awake there. */
export function eventAt(day: Day, minute: number, tolerance: number): DayEvent | null {
  const events = eventsOf(day);
  const isSleep = (e: DayEvent) => e.yarn === 'nap' || e.yarn === 'night';
  let best: DayEvent | null = null;
  let reach = tolerance;
  for (const event of events) {
    if (isSleep(event)) continue;
    const distance = minute < event.from ? event.from - minute : minute > event.to ? minute - event.to : 0;
    if (distance <= reach) {
      reach = distance;
      best = event;
    }
  }
  if (best) return best;
  const sleep = events.find((e) => isSleep(e) && minute >= e.from && minute <= e.to);
  if (sleep) return sleep;

  const naps = day.naps.filter((p) => p.session.start >= day.num * DAY);
  const edges = [day.up, ...naps.flatMap((p) => [p.from, p.session.end - day.num * DAY]), day.bed];
  for (let i = 0; i < edges.length; i += 2) {
    const [from, to] = [edges[i], edges[i + 1]];
    if (from === null || to === null || minute <= from || minute >= to) continue;
    const place = i === 0 ? 'First stretch after waking up' : i === edges.length - 2 ? 'Last stretch before bed' : 'Between naps';
    return {
      key: `awake@${from}`, yarn: 'awake', from, to: Math.min(DAY, to), time: clock(from), name: 'Awake',
      detail: duration(to - from), when: `${clock(from)} to ${clock(to)}`, messages: [place],
    };
  }
  return null;
}
