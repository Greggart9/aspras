"use client";

import { CartesianChart } from "@/components/charts/cartesian-chart";
import type { CartesianChartProps } from "@/components/charts/chart-types";

export function BarChart<T extends object>(props: CartesianChartProps<T>) {
  return <CartesianChart {...props} kind="bar" />;
}
