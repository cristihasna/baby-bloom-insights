import type { Preset } from '@/types/baby-log';
import type { Day, Model } from './day-model';

export const PRESETS: Array<{ value: Preset; label: string }> = [
  { value: 'week', label: '7 days' },
  { value: '2weeks', label: '2 weeks' },
  { value: 'month', label: 'Month' },
  { value: '3months', label: '3 months' },
  { value: 'all', label: 'All' },
];

/** Days in each preset, ending yesterday. The blanket's stitch sizes and labels depend on these numbers. */
export const PRESET_DAYS: Record<Exclude<Preset, 'all'>, number> = { week: 7, '2weeks': 14, month: 30, '3months': 91 };

export type RangeChoice = { preset: Preset } | { preset: 'custom'; from: number; to: number };

/** First and last day number of a choice. `last` is the newest day shown, `earliest` is where "All" begins. */
export function rangeBounds(choice: RangeChoice, last: number, earliest: number): [number, number] {
  if (choice.preset === 'custom') return [Math.min(choice.from, choice.to), Math.min(last, Math.max(choice.from, choice.to))];
  if (choice.preset === 'all') return [Math.min(earliest, last), last];
  return [last - PRESET_DAYS[choice.preset] + 1, last];
}

/**
 * Extra days to load before a range: as many as the range for "the 7 days before", at least the 30 days
 * behind the usual night of the evening before the first day, and one for a sleep that started earlier.
 */
export const lookback = (days: number) => Math.max(31, days <= 100 ? days : 0) + 1;

export interface DayRange {
  choice: RangeChoice;
  /** Every calendar day, oldest first. Decides layout and positions. */
  rows: Day[];
  /** Finished days only. Averages, shares, records and comparisons use these. */
  stats: Day[];
  /** Finished days in the period just before, or null when there is nothing to compare with. */
  before: Day[] | null;
  n: number;
}

/** The part of the model in a range. "All" begins at `earliest`. Days before the first logged one are left out. */
export function selectRange(model: Model, choice: RangeChoice, last: number, earliest = model.first): DayRange {
  const [from, to] = rangeBounds(choice, last, earliest);
  const rows = model.days.slice(Math.max(0, from - model.first), Math.max(0, to - model.first + 1));
  const n = rows.length;
  const start = Math.max(0, from - model.first);
  const before = n > 0 && n <= 100 && start - n >= 0 ? model.days.slice(start - n, start).filter((d) => d.status === 'complete') : null;
  return { choice, rows, stats: rows.filter((d) => d.status === 'complete'), before: before?.length ? before : null, n };
}

/** The newest day in a range with anything logged. */
export function newestLogged(rows: Day[]): Day | null {
  return rows.findLast((d) => d.status !== 'empty') ?? rows.at(-1) ?? null;
}
