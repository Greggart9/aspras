"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ChartContainer } from "@/components/charts/chart-container";
import { ChartDataTable } from "@/components/charts/chart-data-table";
import { ChartLegend } from "@/components/charts/chart-legend";
import { ChartTooltip } from "@/components/charts/chart-tooltip";
import { chartColor, formatChartValue, type ChartColor, type ChartStateProps } from "@/components/charts/chart-types";

export interface DonutDatum {
  label: string;
  value: number;
  color?: ChartColor;
}

export function DonutChart({
  data, title, accessibleLabel, formatValue = formatChartValue, ...props
}: ChartStateProps & { data: readonly DonutDatum[]; formatValue?: (value: number) => string }) {
  const name = accessibleLabel ?? title ?? "Donut chart";
  const slices = data.filter(({ value }) => Number.isFinite(value) && value > 0);
  const legend = slices.map((slice, index) => ({
    id: String(index), label: slice.label, value: formatValue(slice.value), color: chartColor(index, slice.color)
  }));

  return (
    <ChartContainer
      {...props} title={title} accessibleLabel={name} empty={!slices.length}
      legend={<ChartLegend items={legend} />}
      alternative={<ChartDataTable label={name} headers={["Category", "Value"]} rows={legend.map(({ label, value }) => [label, value])} />}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart aria-label={name}>
          <Pie data={slices} dataKey="value" nameKey="label" innerRadius="56%" outerRadius="82%" isAnimationActive={false}>
            {legend.map(({ id, color, label, value }) => (
              <Cell key={id} fill={color} stroke="var(--card)" aria-label={label + ": " + value} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip formatValue={formatValue} />} isAnimationActive={false} />
        </PieChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}
