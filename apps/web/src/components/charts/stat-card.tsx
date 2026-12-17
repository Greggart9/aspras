import type { ComponentProps, ReactNode } from "react";
import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export interface StatCardProps extends Omit<ComponentProps<typeof Card>, "children"> {
  label: string;
  value?: ReactNode;
  icon?: ReactNode;
  description?: string;
  comparisonPeriod?: string;
  loading?: boolean;
  trend?: { label: string; direction: "up" | "down" | "flat"; variant?: ComponentProps<typeof Badge>["variant"] };
}

export function StatCard({ label, value, icon, description, comparisonPeriod, loading, trend, ...props }: StatCardProps) {
  const TrendIcon = trend?.direction === "up" ? ArrowUp : trend?.direction === "down" ? ArrowDown : ArrowRight;
  return (
    <Card {...props}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
        {icon && <span aria-hidden="true" className="text-muted-foreground/80">{icon}</span>}
      </div>
      {loading ? (
        <>
          <p role="status" className="sr-only">Loading {label}…</p>
          <Skeleton aria-hidden="true" className="my-2.5 h-9 w-24" />
        </>
      ) : (
        <>
          <p className="my-2 wrap-anywhere font-serif text-[2rem] leading-none font-normal tabular-nums text-foreground">{value}</p>
          {(trend || comparisonPeriod) && (
            <div className="flex flex-wrap items-center gap-2">
              {trend && (
                <Badge variant={trend.variant ?? "neutral"} className="gap-1">
                  <TrendIcon className="size-3" aria-hidden="true" />{trend.label}
                </Badge>
              )}
              {comparisonPeriod && <span className="text-caption text-muted-foreground">{comparisonPeriod}</span>}
            </div>
          )}
        </>
      )}
      {description && <p className="mt-2 text-body-sm text-muted-foreground">{description}</p>}
    </Card>
  );
}
