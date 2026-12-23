/**
 * Calendar days are integers (days since 1970-01-01) and moments are integers (minutes since then), both in
 * the wall-clock time of the log. Strings are parsed directly, never through `Date`, so neither the browser's
 * time zone nor a clock change can move an event to another minute or day.
 */
export const DAY = 1440;

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const pad = (value: number) => String(value).padStart(2, '0');

/** '2026-01-31' (or a longer ISO string) to a day number. */
export function dayNumber(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 864e5);
}

export function isoDate(num: number): string {
  return new Date(num * 864e5).toISOString().slice(0, 10);
}

/** 'YYYY-MM-DDTHH:mm:ss' to minutes since the epoch, or null if it isn't a timestamp. */
export function parseStamp(stamp: string | null | undefined): number | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(stamp ?? '');
  return match ? dayNumber(match[1]) * DAY + Number(match[2]) * 60 + Number(match[3]) : null;
}

/** Today in the viewer's local calendar. */
export function todayNumber(now = new Date()): number {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5);
}

export interface DateParts {
  year: number;
  month: number; // 0-11
  date: number;
  weekday: number; // 0 is Sunday
}

export function parts(num: number): DateParts {
  const d = new Date(num * 864e5);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), date: d.getUTCDate(), weekday: d.getUTCDay() };
}

export const weekdayShort = (num: number) => WEEKDAYS[parts(num).weekday].slice(0, 3);
export const monthShort = (num: number) => MONTHS[parts(num).month].slice(0, 3);
/** '21 Dec' */
export const dayMonth = (num: number) => `${parts(num).date} ${monthShort(num)}`;
/** 'Monday 21 December' */
export const longDate = (num: number) => {
  const p = parts(num);
  return `${WEEKDAYS[p.weekday]} ${p.date} ${MONTHS[p.month]}`;
};

export const NONE = '–';

/** Minutes to '2h 5m'. Unknown values are a dash. */
export function duration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return NONE;
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  return `${hours ? `${hours}h ` : ''}${total % 60}m`;
}

/** Minutes since any midnight to '07:05'. Unknown values are a dash. */
export function clock(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return NONE;
  const total = ((Math.round(minutes) % DAY) + DAY) % DAY;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
