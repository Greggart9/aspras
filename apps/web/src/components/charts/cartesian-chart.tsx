"use client";

import {
  Bar, BarChart as RechartsBarChart, CartesianGrid, Line, LineChart as RechartsLineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from "recharts";
import { ChartContainer } from "@/components/charts/chart-container";
import { ChartDataTable } from "@/components/charts/chart-data-table";
import { ChartLegend } from "@/components/charts/chart-legend";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import { chartColor, formatChartValue, type CartesianChartProps } from "@/components/charts/chart-types";

const linePatterns = [
  { pattern: "line", dash: undefined }, { pattern: "dashed", dash: "6 3" }, { pattern: "dotted", dash: "1 3" }
] as const;

export function CartesianChart<T extends object>({
  kind, data, categoryKey, categoryLabel, series, formatCategory = String,
  formatValue = formatChartValue, title, accessibleLabel, ...props
}: CartesianChartProps<T> & { kind: "bar" | "line" }) {
  const name = accessibleLabel ?? title ?? (kind === "bar" ? "Bar chart" : "Line chart");
  const line = kind === "line";
  const Chart = line ? RechartsLineChart : RechartsBarChart;
  const legend = series.map((entry, index) => ({
    id: entry.dataKey,
    label: entry.label,
    color: chartColor(index, entry.color),
    pattern: line ? linePatterns[index % linePatterns.length].pattern : undefined
  }));
  const alternative = (
    <ChartDataTable
      label={name}
      headers={[categoryLabel, ...series.map((entry) => entry.label)]}
      rows={data.map((row) => [
        formatCategory(String(row[categoryKey] ?? "")),
        ...series.map(({ dataKey }) => {
          const value = row[dataKey];
          return typeof value === "number" && Number.isFinite(value) ? formatValue(value) : "—";
        })
      ])}
    />
  );

  return (
    <ChartContainer
      {...props} title={title} accessibleLabel={name}
      empty={!data.length || !series.length}
      legend={series.length > 1 ? <ChartLegend items={legend} /> : undefined}
      alternative={alternative}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <Chart data={data} accessibilityLayer aria-label={name} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
          <XAxis
            dataKey={categoryKey}
            axisLine={{ stroke: "var(--chart-axis)" }}
            tickLine={{ stroke: "var(--chart-axis)" }}
            tick={{ fill: "var(--chart-label)" }}
            className="text-caption"
            tickFormatter={(value) => formatCategory(String(value))}
            minTickGap={12}
          />
          <YAxis
            axisLine={{ stroke: "var(--chart-axis)" }}
            tickLine={{ stroke: "var(--chart-axis)" }}
            tick={{ fill: "var(--chart-label)" }}
            className="text-caption"
            tickFormatter={formatValue}
            width={52}
          />
          <Tooltip
            content={<ChartTooltip formatValue={formatValue} />}
            labelFormatter={(label) => formatCategory(String(label))}
            cursor={line ? { stroke: "var(--chart-axis)" } : { fill: "var(--chart-grid)", opacity: 0.55 }}
            isAnimationActive={false}
          />
          {series.map((entry, index) => line
            ? (
              <Line
                key={entry.dataKey} type="linear" dataKey={entry.dataKey} name={entry.label}
                stroke={legend[index].color}
                strokeDasharray={linePatterns[index % linePatterns.length].dash}
                strokeWidth={2} dot={false} isAnimationActive={false}
              />
            ) : (
              <Bar key={entry.dataKey} dataKey={entry.dataKey} name={entry.label} fill={legend[index].color} isAnimationActive={false} />
            ))}
        </Chart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}
