import { ageOn } from '@/domain/age';
import type { Day, Model } from '@/domain/day-model';
import { clock, dayMonth, duration, monthShort, NONE, parts, weekdayShort } from '@/domain/dates';
import { maxOf, meanOf, minOf, spreadOf, sumOf } from '@/domain/math';
import type { DayRange } from '@/domain/range';
import { sleepRange, wakeRange, weightRange } from '@/domain/references';
import { count, diaperCount, oneDecimal, trend, wakingDays } from '@/domain/summary';
import type { ChartSpec } from '@/knit/chart';
import { BAND, BROWN, COLOR, NAP_LINE, TEAL, USUAL_LINE } from '@/knit/palette';

/** A value under a chart for the pinned day. */
export interface Reading {
  name: string;
  value: string;
  color: string;
  round?: boolean;
}

export interface Chart {
  id: string;
  title: string;
  value: string;
  text: string;
  /** Null when there is nothing to draw. */
  spec: ChartSpec<Day> | null;
  readings: (day: Day) => Reading[];
}

/** A chart about the whole range, with no day to pin. */
export interface StillChart {
  id: string;
  title: string;
  value: string;
  text: string;
  alt: string;
  spec: ChartSpec<Slot>;
  legend: Reading[];
  still: true;
}

export interface Section {
  id: string;
  title: string;
  charts: Array<Chart | StillChart>;
}

interface Slot {
  minute: number;
  asleep: number;
  feeding: number;
}

const hours = (v: number) => `${v / 60}h`;
const whole = (v: number) => String(v);
const roundUp = (value: number | null, step: number) => Math.max(1, Math.ceil(Math.max(value ?? 0, step) / step)) * step;
const ticksTo = (max: number, step: number) => Array.from({ length: Math.floor(max / step) }, (_, i) => (i + 1) * step);
const present = (day: Day, value: number) => (day.status === 'empty' ? null : value);
const cap = (value: number | null, max: number) => (value === null ? null : Math.min(max, value));
const BOTH = `repeating-linear-gradient(90deg, ${COLOR.wet} 0 3px, ${COLOR.dirty} 3px 6px)`;

function xLabels(rows: Day[]): Array<[number, string]> {
  const n = rows.length;
  return rows.flatMap((day, i): Array<[number, string]> => {
    const { date } = parts(day.num);
    if (n <= 7) return [[i, weekdayShort(day.num)]];
    if (n <= 14) return [[i, `${weekdayShort(day.num)[0]}${date}`]];
    if (n <= 45) return i % 6 === 0 ? [[i, dayMonth(day.num)]] : [];
    if (n <= 130) return date === 1 || date === 15 ? [[i, dayMonth(day.num)]] : [];
    return date === 1 ? [[i, monthShort(day.num)]] : [];
  });
}

/** Weight gain in grams a week, for every day between two weigh-ins. */
function weeklyGains(weighed: Day[]): Map<number, number> {
  const gains = new Map<number, number>();
  weighed.slice(1).forEach((day, i) => {
    const previous = weighed[i];
    const pace = ((day.weight! - previous.weight!) * 1000 * 7) / (day.num - previous.num);
    for (let num = previous.num + 1; num <= day.num; num++) gains.set(num, pace);
  });
  return gains;
}

const change = (grams: number) => (grams < 0 ? `Down ${Math.abs(grams)} g` : `Up ${grams} g`);

/**
 * The charts for a range. `birth` is null without a birth date, which leaves out everything that depends on
 * age. `historyPending` is true until all earlier days, and so all weigh-ins, are loaded.
 */
export function buildSections(range: DayRange, model: Model, birth: number | null, historyPending: boolean): Section[] {
  const { rows, stats, n } = range;
  if (!n) return [];
  const labels = xLabels(rows);
  const average = (pick: (d: Day) => number | null | undefined) => meanOf(stats, pick);
  const make = (height: number, spec: Omit<ChartSpec<Day>, 'items' | 'height' | 'xLabels'>): ChartSpec<Day> => ({ items: rows, height, xLabels: labels, ...spec });
  const bandFor = (of: (ageDays: number) => [number, number]) =>
    birth === null
      ? undefined
      : (d: Day): [number, number] | null => {
          const age = ageOn(d.num, birth);
          return age ? of(age.days) : null;
        };
  const sleepBand = bandFor(sleepRange);
  const wakeBand = bandFor(wakeRange);
  const weightBand = bandFor((age) => [weightRange(age).lower, weightRange(age).upper]);
  const hoursRange = (r: [number, number] | null | undefined) => (r ? `${r.map((v) => +(v / 60).toFixed(2)).join(' to ')}h` : NONE);
  const before = (d: Day) => model.byNum(d.num - 1);

  // Night stretches
  const waking = wakingDays(range);
  const shown = new Set(waking.map((d) => d.num));
  const night = (pick: (n: NonNullable<Day['night']>) => number | null) => (d: Day) => (shown.has(d.num) ? pick(d.night!) : null);
  const blockNights = rows.filter((d) => d.night && d.up !== null && d.wakeups === null).length;
  const someWaking = rows.filter((d) => d.wakeups !== null).length;
  const blank = waking.length
    ? blockNights ? ` Left blank on the ${blockNights} ${blockNights === 1 ? 'night' : 'nights'} logged as one block.` : ''
    : someWaking
      ? `Only ${someWaking} of ${n} nights had separate stretches logged, too few to draw.`
      : blockNights
        ? 'Not logged in these dates. Nights here were recorded as one block, so there is nothing to draw.'
        : 'No nights were logged in these dates.';
  const longest = waking.length ? waking.reduce((a, b) => (b.night!.longest.minutes > a.night!.longest.minutes ? b : a)) : null;
  const logged = (d: Day, value: (n: NonNullable<Day['night']>) => string) => (d.wakeups === null ? 'not logged' : value(d.night!));

  // Naps
  const mix = new Map<number, number>();
  stats.forEach((d) => mix.set(d.napCount, (mix.get(d.napCount) ?? 0) + 1));
  const napMix = [...mix.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([naps, days]) => `${naps} ${naps === 1 ? 'nap' : 'naps'} on ${days} ${days === 1 ? 'day' : 'days'}`)
    .join(', ');
  const napAverage = average((d) => d.napAverage);

  // Scales
  const maxSleep = Math.max(roundUp(maxOf(rows, (d) => d.nightLogged + d.napLogged), 240), 960);
  const maxNap = roundUp(maxOf(rows, (d) => d.napLongest), 60);
  const maxStretch = roundUp(maxOf(waking, (d) => d.night!.longest.minutes), 120);
  const maxWaking = roundUp(maxOf(waking, (d) => d.wakeups), 2);
  const maxWake = roundUp(cap(maxOf(rows, (d) => Math.max(d.wake ?? 0, wakeBand?.(d)?.[1] ?? 0)), 480), 60);
  const maxEdge = roundUp(cap(maxOf(rows, (d) => Math.max(d.firstGap ?? 0, d.lastGap ?? 0)), 600), 120);
  const maxFeeds = roundUp(maxOf(rows, (d) => d.feedCount), n > 14 ? 4 : 2);
  const maxFeedMinutes = roundUp(maxOf(rows, (d) => d.feedMinutes), 60);
  const maxGap = roundUp(cap(maxOf(rows, (d) => d.feedGap), 480), 60);
  const maxDiapers = roundUp(maxOf(rows, diaperCount), n > 14 ? 3 : 2);

  // Bedtime to wake-up, drawn from 18:00 to 10:00
  const bed = (d: Day) => before(d)?.bed ?? null;
  const evening = (minute: number) => minute - 1080;
  const morning = (minute: number) => minute + 360;
  const bedSpread = spreadOf(stats, (d) => d.bed);
  const upSpread = spreadOf(stats, (d) => d.up);

  // A typical day, by half hour
  const usualUp = average((d) => d.usualUp) ?? 480;
  const usualBed = average((d) => d.usualBed) ?? 1260;
  const share = (test: (d: Day) => boolean) => (stats.length ? (stats.filter(test).length / stats.length) * 100 : 0);
  const slots: Slot[] = Array.from({ length: 48 }, (_, i) => {
    const minute = i * 30 + 15;
    return {
      minute,
      asleep: share((d) => [...d.nights, ...d.naps].some((p) => minute >= p.from && minute < p.to)),
      feeding: share((d) => d.feeds.some((p) => Math.abs(p.from - minute) <= 45)),
    };
  });
  const napSlot = slots.slice(20, 38).reduce((a, b) => (b.asleep > a.asleep ? b : a));
  const atNight = (s: Slot) => s.minute < usualUp || s.minute > usualBed;
  const typicalText = !stats.length
    ? 'Needs at least one finished day.'
    : `How often asleep at each time of day.${napSlot.asleep ? ` ${clock(napSlot.minute - 15)} is the likeliest nap time, ${Math.round(napSlot.asleep)}% of days.` : ''}`;

  // Feeds
  const feeds = sumOf(rows, (d) => d.feedCount);
  const nightFeeds = sumOf(rows, (d) => d.nightFeeds);
  const feedMinutes = sumOf(rows, (d) => d.feedMinutes);
  const fewest = minOf(stats, (d) => d.feedCount);
  const most = maxOf(stats, (d) => d.feedCount);
  const perDay = most === null ? '' : `${fewest === most ? most : `${fewest} to ${most}`} a day. `;

  // Weight
  const last = rows[n - 1].num;
  const weighedAll = model.days.filter((d) => d.weight !== null);
  const weighed = weighedAll.filter((d) => d.num <= last);
  const now = weighed.at(-1);
  const previous = weighed.at(-2);
  const nextWeighIn = weighedAll.find((d) => d.num > last);
  const gains = weeklyGains(nextWeighIn ? [...weighed, nextWeighIn] : weighed);
  const gained = now && previous ? Math.round((now.weight! - previous.weight!) * 1000) : null;
  const nowAge = now ? ageOn(now.num, birth) : null;
  const fromMedian = now && nowAge ? now.weight! - weightRange(nowAge.days).median : null;
  const inRange = rows.flatMap((d) => (d.weight === null ? [] : [d.weight]));
  const bandEnds = weightBand ? [weightBand(rows[0])?.[0], weightBand(rows[n - 1])?.[1]].filter((v): v is number => v !== undefined) : [];
  const lowKg = Math.floor(Math.min(...inRange, ...bandEnds));
  const highKg = Math.max(lowKg + 1, Math.ceil(Math.max(...inRange, ...bandEnds)));
  const canDrawWeight = inRange.length > 0 || bandEnds.length > 0;
  const gainValues = rows.flatMap((d) => gains.get(d.num) ?? []);
  const maxGain = roundUp(Math.max(60, ...gainValues), 100);
  const minGain = Math.min(0, Math.floor(Math.min(0, ...gainValues) / 100) * 100);
  const gainStep = [50, 100, 200, 500, 1000, 2000].find((step) => step >= (maxGain - minGain) / 5) ?? 5000;
  const noWeight = historyPending ? 'Looking for weigh-ins in earlier days.' : 'No weight logged yet.';

  const weightText = !now
    ? noWeight
    : [
        `Weighed ${dayMonth(now.num)}${fromMedian === null ? '' : `, ${Math.abs(fromMedian).toFixed(1)} kg ${fromMedian > 0 ? 'above' : 'below'} the WHO median for boys`}.`,
        gained === null ? '' : `${change(gained)} since ${dayMonth(previous!.num)}.`,
        weightBand ? 'The gold band is the 5th to 95th percentile.' : '',
      ].filter(Boolean).join(' ');

  const usualBedBefore = (d: Day) => {
    const p = before(d);
    return p?.usual ? p.usualBed : null;
  };

  const sections: Section[] = [
    {
      id: 'sleep',
      title: 'Sleep',
      charts: [
        {
          id: 'day-night', title: 'Day and night sleep',
          value: duration(average((d) => d.sleep)),
          text: `${duration(average((d) => d.nightTotal))} at night, ${duration(average((d) => d.napTotal))} in naps.${sleepBand ? ' The gold band is the recommended range for the age.' : ''}`,
          spec: make(200, {
            max: maxSleep, ticks: ticksTo(maxSleep, 240), format: hours, band: sleepBand,
            bars: [{ fill: 'night', value: (d) => present(d, d.nightLogged) }, { fill: 'nap', value: (d) => present(d, d.napLogged) }],
            barLabel: (d) => `${((d.nightLogged + d.napLogged) / 60).toFixed(1).replace('.0', '')}h`,
          }),
          readings: (d) => [
            { name: 'Night', value: d.nightLogged ? duration(d.nightLogged) : NONE, color: COLOR.night },
            { name: 'Naps', value: d.napLogged ? duration(d.napLogged) : NONE, color: COLOR.nap },
            ...(sleepBand ? [{ name: 'Recommended', value: hoursRange(sleepBand(d)), color: BAND }] : []),
          ],
        },
        {
          id: 'naps', title: 'Naps',
          value: napAverage === null ? NONE : `${duration(napAverage)} each`,
          text: `${trend(range, (d) => d.napCount, (v) => `${v.toFixed(1)} a day`) || (napMix ? `${napMix}.` : 'No finished days yet.')} The lower strip counts naps.`,
          spec: make(210, {
            max: maxNap, ticks: ticksTo(maxNap, maxNap > 180 ? 120 : 60), format: hours,
            lines: [{ color: NAP_LINE, value: (d) => d.napAverage }, { color: BROWN, value: (d) => d.napLongest, dotsOnly: true }],
            strip: { fill: 'nap', value: (d) => present(d, d.napCount), max: maxOf(rows, (d) => d.napCount) ?? 1 },
          }),
          readings: (d) => [
            { name: 'Average', value: duration(d.napAverage), color: NAP_LINE },
            { name: 'Longest', value: duration(d.napLongest), color: BROWN, round: true },
            { name: 'Naps', value: d.status === 'empty' ? NONE : String(d.napCount), color: COLOR.nap },
          ],
        },
        {
          id: 'stretches', title: 'Night sleep stretches',
          value: waking.length ? `${duration(meanOf(waking, (d) => d.night!.averageStretch))} each` : 'Not logged',
          text: longest ? `Longest logged stretch was ${duration(longest.night!.longest.minutes)}, on the night of ${dayMonth(longest.night!.evening)}.${blank}` : blank,
          spec: waking.length
            ? make(210, {
                max: maxStretch, ticks: ticksTo(maxStretch, 120), format: hours,
                lines: [{ color: COLOR.night, value: night((x) => x.averageStretch) }, { color: BROWN, value: night((x) => x.longest.minutes), dotsOnly: true }],
                strip: { fill: 'night', value: night((x) => x.stretches.length), max: maxOf(waking, (d) => d.night!.stretches.length) ?? 1 },
              })
            : null,
          readings: (d) => [
            { name: 'Average', value: logged(d, (x) => duration(x.averageStretch)), color: COLOR.night },
            { name: 'Longest', value: logged(d, (x) => duration(x.longest.minutes)), color: BROWN, round: true },
            { name: 'Stretches', value: logged(d, (x) => String(x.stretches.length)), color: COLOR.night },
          ],
        },
        {
          id: 'wakeups', title: 'Night wake-ups',
          value: waking.length ? `${oneDecimal(meanOf(waking, (d) => d.wakeups))} a night` : 'Not logged',
          text: waking.length ? `On the ${waking.length === 1 ? 'one night' : `${waking.length} nights`} with stretches logged.${blank}` : blank,
          spec: waking.length
            ? make(160, {
                max: maxWaking, ticks: ticksTo(maxWaking, maxWaking > 8 ? 4 : 2), format: whole,
                bars: [{ fill: 'wake', value: night((x) => x.wakings.length) }], barLabel: (d) => String(d.wakeups),
              })
            : null,
          readings: (d) => [
            { name: 'Wake-ups', value: logged(d, (x) => String(x.wakings.length)), color: COLOR.wake },
            { name: 'Awake each time', value: logged(d, (x) => duration(x.averageWaking)), color: COLOR.wakeNight },
          ],
        },
        {
          id: 'bedtime', title: 'Bedtime to wake-up',
          value: `${clock(average((d) => d.bed))} to ${clock(average((d) => d.up))}`,
          text: `${bedSpread === null || upSpread === null ? '' : `Bedtime usually moves by ${Math.round(bedSpread)} min either way, wake-up by ${Math.round(upSpread)} min. `}The dashes are the usual times over the 30 days before.`,
          spec: make(180, {
            flip: true, min: 0, max: 960, ticks: [120, 360, 600, 840], format: (v) => clock(v + 1080),
            span: (d) => {
              const from = bed(d);
              return from === null || d.up === null ? null : [evening(from), morning(d.up)];
            },
            lines: [
              { color: USUAL_LINE, thin: true, raw: true, dash: true, value: (d) => { const b = usualBedBefore(d); return b === null ? null : evening(b); } },
              { color: USUAL_LINE, thin: true, raw: true, dash: true, value: (d) => (d.usual ? morning(d.usualUp) : null) },
            ],
          }),
          readings: (d) => [
            { name: 'Bed', value: bed(d) === null ? 'not logged' : clock(bed(d)), color: COLOR.night },
            { name: 'Up', value: d.up === null ? 'not logged' : clock(d.up), color: COLOR.night },
            { name: 'Usual', value: `${clock(usualBedBefore(d))} to ${d.usual ? clock(d.usualUp) : NONE}`, color: USUAL_LINE },
          ],
        },
        {
          id: 'typical', title: 'A typical day', still: true,
          value: napSlot.asleep ? `Nap at ${clock(napSlot.minute - 15)}` : NONE,
          text: typicalText,
          alt: `Share of days asleep and feeding by half hour. ${typicalText}`,
          spec: {
            items: slots, height: 170, xEdges: true, xLabels: [[0, '00'], [12, '06'], [24, '12'], [36, '18'], [48, '24']],
            max: 100, ticks: [50, 100], format: (v) => `${v}%`,
            bars: [{ fill: 'night', value: (s: Slot) => (atNight(s) ? s.asleep : 0) }, { fill: 'nap', value: (s: Slot) => (atNight(s) ? 0 : s.asleep) }],
            lines: [{ color: COLOR.feed, value: (s: Slot) => s.feeding, raw: true }],
          },
          legend: [
            { name: 'Asleep', value: '', color: COLOR.night },
            { name: 'Asleep, daytime', value: '', color: COLOR.nap },
            { name: 'Feeding', value: '', color: COLOR.feed },
          ],
        },
      ],
    },
    {
      id: 'awake',
      title: 'Awake',
      charts: [
        {
          id: 'wake-windows', title: 'Wake windows',
          value: duration(average((d) => d.wake)),
          text: [
            trend(range, (d) => d.wake, duration),
            wakeBand ? 'The gold band is typical for the age.' : '',
            waking.length ? 'The lower line is time awake per night waking.' : 'Time awake at night is not logged in these dates.',
          ].filter(Boolean).join(' '),
          spec: make(190, {
            max: maxWake, ticks: ticksTo(maxWake, maxWake > 300 ? 120 : 60), format: hours, band: wakeBand,
            lines: [{ color: COLOR.wake, value: (d) => d.wake }, { color: COLOR.night, value: night((x) => x.averageWaking) }],
          }),
          readings: (d) => [
            { name: 'Day', value: duration(d.wake), color: COLOR.wake },
            { name: 'Night', value: logged(d, (x) => duration(x.averageWaking)), color: COLOR.night },
            ...(wakeBand ? [{ name: 'Typical', value: hoursRange(wakeBand(d)), color: BAND }] : []),
          ],
        },
        {
          id: 'first-last', title: 'First and last stretch',
          value: `${duration(average((d) => d.lastGap))} last`,
          text: `The first stretch after waking up averages ${duration(average((d) => d.firstGap))}, the last one before bed ${duration(average((d) => d.lastGap))}.`,
          spec: make(190, {
            max: maxEdge, ticks: ticksTo(maxEdge, 120), format: hours,
            lines: [{ color: TEAL, value: (d) => d.firstGap }, { color: COLOR.feed, value: (d) => d.lastGap }],
          }),
          readings: (d) => [
            { name: 'First', value: duration(d.firstGap), color: TEAL },
            { name: 'Last before bed', value: duration(d.lastGap), color: COLOR.feed },
          ],
        },
      ],
    },
    {
      id: 'feeds',
      title: 'Feeds',
      charts: [
        {
          id: 'feed-count', title: 'Feeds a day',
          value: oneDecimal(average((d) => d.feedCount)),
          text: !feeds ? 'None logged in these dates.' : `${perDay}${nightFeeds ? `About ${Math.round((nightFeeds / feeds) * 100)}% of them at night.` : 'None logged between bedtime and wake-up.'}`,
          spec: make(180, {
            max: maxFeeds, ticks: ticksTo(maxFeeds, maxFeeds > 8 ? 4 : 2), format: whole,
            bars: [{ fill: 'feed', value: (d) => present(d, d.feedCount - d.nightFeeds) }, { fill: 'night', value: (d) => present(d, d.nightFeeds) }],
            barLabel: (d) => String(d.feedCount),
          }),
          readings: (d) => [
            { name: 'Day', value: d.status === 'empty' ? NONE : String(d.feedCount - d.nightFeeds), color: COLOR.feed },
            { name: 'Night', value: d.status === 'empty' ? NONE : String(d.nightFeeds), color: COLOR.night },
          ],
        },
        {
          id: 'feed-time', title: 'Time spent feeding',
          value: `${duration(average((d) => d.feedMinutes))} a day`,
          text: !feeds ? 'None logged in these dates.' : trend(range, (d) => d.feedMinutes, duration) || `About ${duration(feedMinutes / feeds)} per feed, ${duration(feedMinutes)} in all.`,
          spec: make(180, {
            max: maxFeedMinutes, ticks: ticksTo(maxFeedMinutes, maxFeedMinutes > 180 ? 120 : 60), format: hours,
            bars: [{ fill: 'feed', value: (d) => present(d, d.feedMinutes) }], barLabel: (d) => duration(d.feedMinutes),
          }),
          readings: (d) => [
            { name: 'Feeding', value: d.feedCount ? duration(d.feedMinutes) : NONE, color: COLOR.feed },
            { name: 'Per feed', value: d.feedCount ? duration(d.feedMinutes / d.feedCount) : NONE, color: COLOR.feed },
          ],
        },
        {
          id: 'feed-gap', title: 'Gap between feeds',
          value: duration(average((d) => d.feedGap)),
          text: trend(range, (d) => d.feedGap, duration) || 'Average time from one feed starting to the next, within a day.',
          spec: make(180, {
            max: maxGap, ticks: ticksTo(maxGap, maxGap > 240 ? 120 : 60), format: hours,
            lines: [{ color: COLOR.feed, value: (d) => d.feedGap }],
          }),
          readings: (d) => [{ name: 'Average gap', value: duration(d.feedGap), color: COLOR.feed }],
        },
      ],
    },
    {
      id: 'diapers',
      title: 'Diapers',
      charts: [
        {
          id: 'diapers-count', title: 'Diaper changes',
          value: `${count(sumOf(rows, diaperCount))} in all`,
          text: `${oneDecimal(average(diaperCount))} a day. ${count(sumOf(rows, (d) => d.wetOnly))} wet, ${count(sumOf(rows, (d) => d.dirtyOnly))} dirty, ${count(sumOf(rows, (d) => d.both))} both.`,
          spec: make(190, {
            max: maxDiapers, ticks: ticksTo(maxDiapers, maxDiapers > 8 ? 3 : 2), format: whole,
            bars: [
              { fill: 'both', value: (d) => present(d, d.both) },
              { fill: 'wet', value: (d) => present(d, d.wetOnly) },
              { fill: 'dirty', value: (d) => present(d, d.dirtyOnly) },
            ],
            barLabel: (d) => String(diaperCount(d)),
          }),
          readings: (d) => {
            const value = (v: number) => (d.status === 'empty' ? NONE : String(v));
            return [
              { name: 'Both', value: value(d.both), color: BOTH },
              { name: 'Wet', value: value(d.wetOnly), color: COLOR.wet },
              { name: 'Dirty', value: value(d.dirtyOnly), color: COLOR.dirty },
            ];
          },
        },
      ],
    },
    {
      id: 'growth',
      title: 'Growth',
      charts: [
        {
          id: 'weight', title: 'Weight',
          value: now ? `${now.weight!.toFixed(2)} kg` : historyPending ? NONE : 'None yet',
          text: weightText,
          spec: canDrawWeight
            ? make(210, {
                min: lowKg, max: highKg, ticks: ticksTo(highKg, highKg - lowKg > 6 ? 2 : 1).filter((v) => v > lowKg), format: (v) => `${v}kg`,
                band: weightBand,
                lines: [
                  ...(birth === null ? [] : [{ color: BROWN, thin: true, dash: true, raw: true, value: (d: Day) => { const age = ageOn(d.num, birth); return age && weightRange(age.days).median; } }]),
                  { color: TEAL, raw: true, join: true, points: true, value: (d) => d.weight },
                ],
              })
            : null,
          readings: (d) => {
            const age = ageOn(d.num, birth);
            const who = age && weightRange(age.days);
            return [
              { name: 'Weight', value: d.weight === null ? 'not weighed' : `${d.weight.toFixed(2)} kg`, color: TEAL },
              ...(who
                ? [
                    { name: 'Median', value: `${who.median.toFixed(2)} kg`, color: BROWN },
                    { name: 'Range', value: `${who.lower.toFixed(1)} to ${who.upper.toFixed(1)} kg`, color: BAND },
                  ]
                : []),
            ];
          },
        },
        ...(n > 31
          ? [
              {
                id: 'gain', title: 'Weight gain',
                value: gained === null ? NONE : `${Math.round((gained * 7) / (now!.num - previous!.num))} g a week`,
                text: gained === null ? (historyPending ? noWeight : 'Needs two weigh-ins.') : `Pace between weigh-ins. ${change(gained)} since ${dayMonth(previous!.num)}.`,
                spec: gainValues.length
                  ? make(180, {
                      min: minGain, max: maxGain,
                      ticks: ticksTo(maxGain, gainStep).concat(minGain < 0 ? [0] : [], -minGain >= gainStep / 2 ? [minGain] : []), format: (v: number) => `${v}g`,
                      bars: [{ fill: 'wet' as const, value: (d: Day) => gains.get(d.num) }],
                    })
                  : null,
                readings: (d: Day): Reading[] => {
                  const gain = gains.get(d.num);
                  return [{ name: 'Gain', value: gain === undefined ? 'not known yet' : `${Math.round(gain)} g a week`, color: COLOR.wet }];
                },
              },
            ]
          : []),
      ],
    },
  ];
  // Charts with nothing to draw go last in their section.
  for (const section of sections) section.charts.sort((a, b) => Number(b.spec !== null) - Number(a.spec !== null));
  return sections;
}

