import type { ComponentProps } from "react";
import type { ChartContainer } from "@/components/charts/chart-container";

export const chartColors = [
  "chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"
] as const;

export type ChartColor = typeof chartColors[number];

type NumericKey<T> = Extract<{ [Key in keyof T]-?: NonNullable<T[Key]> extends number ? Key : never }[keyof T], string>;

export interface ChartSeries<T> {
  dataKey: NumericKey<T>;
  label: string;
  color?: ChartColor;
}

export type ChartStateProps = Omit<ComponentProps<typeof ChartContainer>, "children" | "empty" | "legend" | "alternative">;

export interface CartesianChartProps<T extends object> extends ChartStateProps {
  data: T[];
  categoryKey: Extract<keyof T, string>;
  categoryLabel: string;
  series: readonly ChartSeries<T>[];
  formatValue?: (value: number) => string;
  formatCategory?: (value: string) => string;
}

const numberFormat = new Intl.NumberFormat("en");
export const formatChartValue = (value: number) => numberFormat.format(value);
export const chartColor = (index: number, token?: ChartColor) => "var(--" + (token ?? chartColors[index % chartColors.length]) + ")";
