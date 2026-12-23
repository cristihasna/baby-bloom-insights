const DAYS_PER_MONTH = 30.4375;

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

export interface WeightRange {
  /** 5th percentile, median and 95th percentile, in kilograms. */
  lower: number;
  median: number;
  upper: number;
}

/** WHO weight range at an age, interpolated between months and held at the ends of the table. */
export function weightRange(ageDays: number): WeightRange {
  const table = WHO_BOYS_WEIGHT_REFERENCE_KG;
  const month = Math.max(0, Math.min(table.length - 1, ageDays / DAYS_PER_MONTH));
  const low = Math.min(table.length - 2, Math.floor(month));
  const mix = (a: number, b: number) => a + (b - a) * (month - low);
  const [a, b] = [table[low], table[low + 1]];
  return { lower: mix(a.lower, b.lower), median: mix(a.median, b.median), upper: mix(a.upper, b.upper) };
}

/** Recommended sleep per 24 hours, in minutes. */
export function sleepRange(ageDays: number): [number, number] {
  if (ageDays <= 90) return [14 * 60, 17 * 60];
  if (ageDays <= 365) return [12 * 60, 16 * 60];
  return [11 * 60, 14 * 60];
}

const WAKE_WINDOWS = [
  { maxAgeDays: 27, range: [30, 60] },
  { maxAgeDays: 83, range: [60, 90] },
  { maxAgeDays: 121, range: [75, 120] },
  { maxAgeDays: 213, range: [120, 180] },
  { maxAgeDays: 304, range: [150, 210] },
  { maxAgeDays: 426, range: [180, 240] },
  { maxAgeDays: Infinity, range: [240, 360] },
] satisfies Array<{ maxAgeDays: number; range: [number, number] }>;

/** Typical time awake between daytime sleeps, in minutes. */
export function wakeRange(ageDays: number): [number, number] {
  return WAKE_WINDOWS.find((w) => ageDays <= w.maxAgeDays)!.range as [number, number];
}
