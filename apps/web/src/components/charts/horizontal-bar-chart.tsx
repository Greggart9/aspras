"use client";

import {
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { ChartContainer } from "@/components/charts/chart-container";
import { ChartDataTable } from "@/components/charts/chart-data-table";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import {
  chartColor,
  formatChartValue,
  type ChartColor,
  type ChartStateProps
} from "@/components/charts/chart-types";

export interface HorizontalBarDatum {
  label: string;
  value: number;
}

export interface HorizontalBarChartProps extends ChartStateProps {
  data: readonly HorizontalBarDatum[];
  categoryLabel: string;
  valueLabel: string;
  color?: ChartColor;
  formatValue?: (value: number) => string;
  overlapNote?: string;
}

function truncateCategoryLabel(value: string): string {
  return value.length > 26 ? `${value.slice(0, 24)}…` : value;
}

export function HorizontalBarChart({
  data,
  categoryLabel,
  valueLabel,
  color = "chart-1",
  formatValue = formatChartValue,
  title,
  description,
  accessibleLabel,
  overlapNote,
  plotClassName,
  ...props
}: HorizontalBarChartProps) {
  const name = accessibleLabel ?? title ?? "Horizontal bar chart";
  const chartData = data.map((item) => ({
    label: item.label,
    value: item.value
  }));

  const combinedDescription =
    description && overlapNote ? (
      `${description} ${overlapNote}`
    ) : (
      overlapNote ?? description
    );

  const dynamicPlotHeight =
    chartData.length > 7
      ? "h-80 sm:h-96"
      : chartData.length > 4
        ? "h-72 sm:h-80"
        : plotClassName;

  return (
    <ChartContainer
      {...props}
      title={title}
      description={combinedDescription}
      accessibleLabel={name}
      empty={!chartData.length}
      plotClassName={dynamicPlotHeight}
      alternative={
        <ChartDataTable
          label={name}
          headers={[categoryLabel, valueLabel]}
          rows={chartData.map((row) => [row.label, formatValue(row.value)])}
        />
      }
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <RechartsBarChart
          data={chartData}
          layout="vertical"
          accessibilityLayer
          aria-label={name}
          margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
        >
          <CartesianGrid stroke="var(--chart-grid)" horizontal={false} />
          <XAxis
            type="number"
            allowDecimals={false}
            axisLine={{ stroke: "var(--chart-axis)" }}
            tickLine={{ stroke: "var(--chart-axis)" }}
            tick={{ fill: "var(--chart-label)" }}
            className="text-caption"
            tickFormatter={formatValue}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={150}
            axisLine={{ stroke: "var(--chart-axis)" }}
            tickLine={{ stroke: "var(--chart-axis)" }}
            tick={{ fill: "var(--chart-label)" }}
            className="text-caption"
            tickFormatter={(value) => truncateCategoryLabel(String(value))}
          />
          <Tooltip
            content={<ChartTooltip formatValue={formatValue} />}
            cursor={{ fill: "var(--chart-grid)", opacity: 0.55 }}
            isAnimationActive={false}
          />
          <Bar
            dataKey="value"
            name={valueLabel}
            fill={chartColor(0, color)}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          />
        </RechartsBarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}
