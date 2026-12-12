import type { TooltipProps } from "recharts";
import { formatChartValue } from "@/components/charts/chart-types";

type TooltipValue = number | string | (number | string)[];

export function ChartTooltip({ active, payload, label, formatValue = formatChartValue }:
  TooltipProps<TooltipValue, string> & { formatValue?: (value: number) => string }) {
  if (!active || !payload?.length) return null;

  return (
    <div role="status" className="max-w-60 rounded-md border border-border bg-chart-tooltip-background p-3 text-body-sm text-chart-tooltip-foreground shadow-md">
      {label != null && <p className="mb-1 font-semibold">{label}</p>}
      <dl className="grid gap-1">
        {payload.map((entry, index) => (
          <div key={index} className="flex flex-wrap justify-between gap-x-4">
            <dt>{entry.name}</dt>
            <dd className="font-medium tabular-nums">
              {typeof entry.value === "number" ? formatValue(entry.value) : entry.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
