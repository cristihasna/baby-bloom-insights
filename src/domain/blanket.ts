import type { Binding, FabricSpec } from '@/knit/fabric';
import type { Hidden } from '@/knit/stitches';
import { ageOn, ageShort } from './age';
import { dayMonth, monthShort, MONTHS, parts, weekdayShort } from './dates';
import type { DayRange } from './range';

/** Long ranges leave diapers out unless the viewer asks for them. */
export function hiddenYarns(chosen: Hidden, n: number): Hidden {
  return { ...chosen, wet: chosen.wet ?? n > 14, dirty: chosen.dirty ?? n > 14 };
}

/** Sizes, labels and rows of the blanket. Longer ranges get thinner rows with fewer stitches. */
export function blanketSpec(range: DayRange, chosen: Hidden, width: number, birth: number | null): FabricSpec {
  const { n } = range;
  const cols = width >= 560 ? 144 : 72;
  const fine = cols > 100;
  const rowsPerDay = n <= 7 ? (fine ? 14 : 10) : n <= 14 ? (fine ? 8 : 6) : n <= 31 ? (fine ? 4 : 3) : n <= 100 ? 2 : 1;
  const rowPx = n <= 31 ? 4.67 : n <= 100 ? 3.67 : fine ? 2 : 2.67;
  const big = width > 700;
  const base = rowsPerDay * rowPx;
  const open = Math.max(big ? 104 : 88, base * 1.9);
  const tails = n < 2 ? [] : base < 10 ? [24, 15, 9, 5, 2] : base < 30 ? [12, 6, 2] : [6];
  const rows = range.rows.toReversed();

  const tags: FabricSpec['tags'] = [];
  const bindings: Array<Binding & { key: string }> = [];
  let previousWeek = -1;
  rows.forEach((day, i) => {
    const p = parts(day.num);
    const tag =
      n > 130 ? (p.date === 1 ? MONTHS[p.month] : '')
      : n > 45 ? (p.date === 1 || p.date === 15 ? dayMonth(day.num) : '')
      : n > 14 ? (p.weekday === 1 ? `Mon ${p.date}` : '')
      : `${weekdayShort(day.num)} ${p.date}`;
    if (tag) tags.push([i, tag]);

    const age = ageOn(day.num, birth);
    let key: string;
    let labels: string[];
    let week = 0;
    if (age) {
      const short = ageShort(age);
      week = age.week;
      if (n > 31) {
        key = short;
        const words = age.months === 0 ? 'newborn' : age.months < 12 ? `${age.months} month${age.months === 1 ? '' : 's'}` : short === '1y 0m' ? '1 year' : short;
        labels = [words, short];
      } else {
        key = `${short}/${week}`;
        labels = [`${short}, week ${week}`, `week ${week}`, `w${week}`];
      }
    } else {
      key = `${p.year}/${p.month}`;
      labels = [MONTHS[p.month], monthShort(day.num)];
    }
    const block = bindings.at(-1);
    if (!block || block.key !== key) bindings.push({ key, from: i, to: i, labels, ticks: [] });
    else {
      if (n > 31 && age && week !== previousWeek) block.ticks.push(i);
      block.to = i;
    }
    previousWeek = week;
  });

  return {
    rows, cols, rowsPerDay, rowPx, hidden: hiddenYarns(chosen, n), chosen,
    width, clothWidth: width - (big ? 34 : 26),
    height: n * base + open - base + 2 * tails.reduce((a, b) => a + b, 0),
    base, open, tails, tags, bindings, big,
  };
}
