import { addMonths, differenceInMonths } from 'date-fns';
import { parts } from './dates';

/** Local midnight as a Date for date-fns, which only does calendar arithmetic here. */
const local = (num: number) => {
  const p = parts(num);
  return new Date(p.year, p.month, p.date);
};
const numberOf = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

export interface Age {
  days: number;
  months: number;
  /** Week within the current month of age, from 1. */
  week: number;
}

/** Age on a day, or null when there is no birth date or the day is before it. */
export function ageOn(num: number, birth: number | null): Age | null {
  if (birth === null || num < birth) return null;
  const months = differenceInMonths(local(num), local(birth));
  const monthStart = numberOf(addMonths(local(birth), months));
  return { days: num - birth, months, week: Math.floor((num - monthStart) / 7) + 1 };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** '1 year 1 month, week 2' */
export function ageText(age: Age | null): string {
  if (!age) return '';
  const years = Math.floor(age.months / 12);
  const months = age.months % 12;
  const words = [years ? plural(years, 'year') : '', months || !years ? plural(months, 'month') : ''].filter(Boolean);
  return `${words.join(' ')}, week ${age.week}`;
}

/** '1y 1m', or '5m' in the first year. */
export function ageShort(age: Age): string {
  const years = Math.floor(age.months / 12);
  return `${years ? `${years}y ` : ''}${age.months % 12}m`;
}

/** Label for a row of the month table. */
export function monthLabel(months: number): string {
  return months === 0 ? 'Under 1 month' : plural(months, 'month');
}

