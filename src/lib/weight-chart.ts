import { differenceInDays, differenceInWeeks, parseISO } from 'date-fns';
import type { DaySummary } from '@/types/baby-log';

export const AVERAGE_DAYS_PER_MONTH = 30.4375;

// WHO boys weight-for-age percentiles, published by CDC/WHO.
// Source: https://ftp.cdc.gov/pub/Health_Statistics/NCHS/growthcharts/WHO-Boys-Weight-for-age-Percentiles.csv
export const WHO_BOYS_WEIGHT_REFERENCE_KG = [
  { month: 0, lower: 2.603994, median: 3.3464, upper: 4.214527 },
  { month: 1, lower: 3.566165, median: 4.4709, upper: 5.542933 },
  { month: 2, lower: 4.522344, median: 5.5675, upper: 6.798348 },
  { month: 3, lower: 5.240269, median: 6.3762, upper: 7.708329 },
  { month: 4, lower: 5.797135, median: 7.0023, upper: 8.412602 },
  { month: 5, lower: 6.244465, median: 7.5105, upper: 8.991445 },
  { month: 6, lower: 6.611702, median: 7.934, upper: 9.481939 },
  { month: 7, lower: 6.922131, median: 8.297, upper: 9.908738 },
  { month: 8, lower: 7.19127, median: 8.6151, upper: 10.28713 },
  { month: 9, lower: 7.431644, median: 8.9014, upper: 10.63055 },
  { month: 10, lower: 7.651572, median: 9.1649, upper: 10.94868 },
  { month: 11, lower: 7.857229, median: 9.4122, upper: 11.24845 },
  { month: 12, lower: 8.052577, median: 9.6479, upper: 11.53526 },
  { month: 13, lower: 8.239848, median: 9.8749, upper: 11.81281 },
  { month: 14, lower: 8.421033, median: 10.0953, upper: 12.08325 },
  { month: 15, lower: 8.597424, median: 10.3108, upper: 12.34891 },
  { month: 16, lower: 8.770274, median: 10.5228, upper: 12.61125 },
  { month: 17, lower: 8.939942, median: 10.7319, upper: 12.87128 },
  { month: 18, lower: 9.107002, median: 10.9385, upper: 13.12906 },
  { month: 19, lower: 9.27136, median: 11.143, upper: 13.38579 },
  { month: 20, lower: 9.434095, median: 11.3462, upper: 13.64181 },
  { month: 21, lower: 9.595435, median: 11.5486, upper: 13.89795 },
  { month: 22, lower: 9.755556, median: 11.7504, upper: 14.15453 },
  { month: 23, lower: 9.914417, median: 11.9514, upper: 14.41108 },
  { month: 24, lower: 10.07194, median: 12.1515, upper: 14.66753 },
];

function interpolateWhoReferenceAtAgeDays(ageDays: number) {
  const ageMonths = ageDays / AVERAGE_DAYS_PER_MONTH;

  if (ageMonths <= WHO_BOYS_WEIGHT_REFERENCE_KG[0].month) {
    return WHO_BOYS_WEIGHT_REFERENCE_KG[0];
  }

  const lastPoint = WHO_BOYS_WEIGHT_REFERENCE_KG[WHO_BOYS_WEIGHT_REFERENCE_KG.length - 1];
  if (ageMonths >= lastPoint.month) {
    return lastPoint;
  }

  const upperIndex = WHO_BOYS_WEIGHT_REFERENCE_KG.findIndex((point) => point.month >= ageMonths);
  const upperPoint = WHO_BOYS_WEIGHT_REFERENCE_KG[upperIndex];
  const lowerPoint = WHO_BOYS_WEIGHT_REFERENCE_KG[upperIndex - 1];
  const ratio = (ageMonths - lowerPoint.month) / (upperPoint.month - lowerPoint.month);

  return {
    month: ageMonths,
    lower: lowerPoint.lower + (upperPoint.lower - lowerPoint.lower) * ratio,
    median: lowerPoint.median + (upperPoint.median - lowerPoint.median) * ratio,
    upper: lowerPoint.upper + (upperPoint.upper - lowerPoint.upper) * ratio,
  };
}


export interface WeightChartPoint {
  date: string | null;
  dateValue: number | null;
  weight?: number;
  ageDays: number | null;
  week: string;
  referenceWeight?: number;
  referenceLower?: number;
  referenceUpper?: number;
  referenceBand?: number;
}

function withReference(ageDays: number) {
  const reference = interpolateWhoReferenceAtAgeDays(ageDays);
  return {
    referenceWeight: reference.median,
    referenceLower: reference.lower,
    referenceUpper: reference.upper,
    referenceBand: reference.upper - reference.lower,
  };
}

/**
 * Builds chart rows: one row per weight measurement (never dropped or merged),
 * each carrying WHO reference values, plus reference-only rows at WHO month
 * boundaries between the first and last measurement to draw a smooth curve.
 */
export function buildWeightChartData(
  data: DaySummary[],
  birthDate: string | null,
): WeightChartPoint[] {
  const entries = data
    .filter(
      (d) => typeof d.weight === 'number' && Number.isFinite(d.weight) && d.weight > 0,
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  if (entries.length === 0) return [];

  if (!birthDate) {
    // Without a birth date there is no age, so no WHO reference can be computed.
    return entries.map((d) => ({
      date: d.date,
      dateValue: parseISO(d.date).getTime(),
      weight: d.weight! / 1000,
      ageDays: null,
      week: d.date,
    }));
  }

  const birth = parseISO(birthDate);
  const rows: WeightChartPoint[] = entries.map((d) => {
    const day = parseISO(d.date);
    const ageDays = differenceInDays(day, birth);
    return {
      date: d.date,
      dateValue: day.getTime(),
      weight: d.weight! / 1000, // grams -> kg
      ageDays,
      week: `Week ${Math.max(differenceInWeeks(day, birth), 0) + 1}`,
      ...withReference(ageDays),
    };
  });

  const minAge = rows[0].ageDays!;
  const maxAge = rows[rows.length - 1].ageDays!;
  for (const point of WHO_BOYS_WEIGHT_REFERENCE_KG) {
    const ageDays = point.month * AVERAGE_DAYS_PER_MONTH;
    if (ageDays > minAge && ageDays < maxAge) {
      rows.push({
        date: null,
        dateValue: null,
        ageDays,
        week: `Week ${Math.floor(ageDays / 7) + 1}`,
        ...withReference(ageDays),
      });
    }
  }

  return rows.sort((a, b) => a.ageDays! - b.ageDays!);
}
