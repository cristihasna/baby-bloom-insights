import { useMemo } from 'react';
import {
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import type { TooltipProps } from 'recharts';
import { format, parseISO } from 'date-fns';
import { buildWeightChartData } from '@/lib/weight-chart';
import { DaySummary } from '@/types/baby-log';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface WeightChartProps {
  data: DaySummary[];
  birthDate: string | null;
}

export function WeightChart({ data, birthDate }: WeightChartProps) {
  const WeightTooltip = ({ active, payload, label }: TooltipProps<number, string>) => {
    if (!active || !payload || payload.length === 0) {
      return null;
    }

    const point = payload[0]?.payload as
      | {
          date: string | null;
          week: string;
          ageDays: number | null;
          weight?: number;
          referenceWeight?: number;
          referenceLower?: number;
          referenceUpper?: number;
        }
      | undefined;

    if (!point) {
      return null;
    }

    const title = point.ageDays !== null && point.date
      ? `${point.week} • ${format(parseISO(point.date), 'MMM d, yyyy')}`
      : point.ageDays !== null
        ? point.week
        : point.date
          ? format(parseISO(point.date), 'MMM d, yyyy')
          : String(label);

    return (
      <div
        className="rounded-md border bg-card p-3 shadow-sm"
        style={{ borderColor: 'hsl(var(--border))' }}
      >
        <p className="mb-2 font-medium text-foreground">{title}</p>
        {point.weight !== undefined ? (
          <p className="text-sm" style={{ color: 'hsl(var(--baby-mint))' }}>
            Actual weight : {point.weight.toFixed(2)} kg
          </p>
        ) : null}
        {point.referenceWeight !== undefined ? (
          <p className="text-sm" style={{ color: 'hsl(var(--baby-sleep))' }}>
            WHO median (boys) : {point.referenceWeight.toFixed(2)} kg
          </p>
        ) : null}
        {point.referenceLower !== undefined && point.referenceUpper !== undefined ? (
          <p className="text-sm" style={{ color: 'hsl(var(--baby-sleep))' }}>
            WHO range (5th-95th) : {point.referenceLower.toFixed(2)}-{point.referenceUpper.toFixed(2)} kg
          </p>
        ) : null}
      </div>
    );
  };

  const chartData = useMemo(() => {
    return buildWeightChartData(data, birthDate);
  }, [data, birthDate]);

  const isAgeBasedAxis = birthDate !== null;

  if (chartData.length === 0) {
    return (
      <Card className="rounded-lg">
        <CardHeader>
          <CardTitle className="text-lg">Weight Progress</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">No weight data available</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-lg">
      <CardHeader>
        <CardTitle className="text-lg">Weight Progress</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={280}>
          <ComposedChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
            <XAxis
              type="number"
              dataKey={isAgeBasedAxis ? 'ageDays' : 'dateValue'}
              domain={['dataMin', 'dataMax']}
              tick={{ fontSize: 12 }}
              className="fill-muted-foreground"
              allowDuplicatedCategory={false}
              tickFormatter={(value: number) =>
                isAgeBasedAxis
                  ? `Week ${Math.floor(value / 7) + 1}`
                  : format(new Date(value), 'MMM d')
              }
              interval="preserveStartEnd"
            />
            <YAxis
              tick={{ fontSize: 12 }}
              className="fill-muted-foreground"
              tickFormatter={(value) => `${value}kg`}
            />
            <Tooltip
              content={<WeightTooltip />}
            />
            <Legend
              formatter={(value) => {
                if (value === 'weight') return 'Actual weight';
                if (value === 'referenceBand') return 'WHO range (5th-95th)';
                if (value === 'referenceWeight') return 'WHO median (boys)';
                return value;
              }}
            />
            <Area
              type="monotone"
              dataKey="referenceLower"
              stackId="who-band"
              stroke="none"
              fill="transparent"
              activeDot={false}
              legendType="none"
            />
            <Area
              type="monotone"
              dataKey="referenceBand"
              name="referenceBand"
              stackId="who-band"
              stroke="none"
              fill="hsl(var(--baby-sleep))"
              fillOpacity={0.14}
              activeDot={false}
            />
            <Line
              type="monotone"
              dataKey="weight"
              name="weight"
              stroke="hsl(var(--baby-mint))"
              strokeWidth={3}
              dot={{ fill: 'hsl(var(--baby-mint))', strokeWidth: 0, r: 4 }}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="referenceWeight"
              name="referenceWeight"
              stroke="hsl(var(--baby-sleep))"
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={false}
              connectNulls
            />
          </ComposedChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
