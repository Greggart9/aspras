import { cn } from "@/lib/utils";

export interface ChartLegendItem {
  id: string;
  label: string;
  color: string;
  pattern?: "line" | "dashed" | "dotted";
  value?: string;
}

export function ChartLegend({ items }: { items: readonly ChartLegendItem[] }) {
  return (
    <ul aria-label="Chart legend" className="flex flex-wrap gap-x-4 gap-y-2 text-body-sm">
      {items.map(({ id, label, color, pattern, value }) => (
        <li key={id} className="inline-flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              "w-4 shrink-0",
              pattern ? "border-t-2" : "h-2 rounded-xs",
              pattern === "dashed" && "border-dashed",
              pattern === "dotted" && "border-dotted"
            )}
            style={pattern ? { borderColor: color } : { backgroundColor: color }}
          />
          <span className="wrap-anywhere">{label}{value !== undefined && <span className="text-muted-foreground"> · {value}</span>}</span>
        </li>
      ))}
    </ul>
  );
}
