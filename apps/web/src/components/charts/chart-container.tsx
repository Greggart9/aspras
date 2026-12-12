import type { ReactNode } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState, type ErrorStateProps } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface ChartContainerProps {
  title?: string;
  description?: string;
  accessibleLabel?: string;
  loading?: boolean;
  empty?: boolean;
  emptyLabel?: string;
  errorState?: ErrorStateProps;
  children: ReactNode;
  legend?: ReactNode;
  alternative?: ReactNode;
  className?: string;
  plotClassName?: string;
}

export function ChartContainer({
  title, description, accessibleLabel, loading, empty, emptyLabel = "No chart data",
  errorState, children, legend, alternative, className, plotClassName
}: ChartContainerProps) {
  return (
    <figure
      aria-label={accessibleLabel}
      className={cn("min-w-0 space-y-4 rounded-lg border border-border bg-card p-card-padding text-card-foreground", className)}
    >
      {(title || description) && (
        <figcaption className="space-y-1">
          {title && <p className="text-heading-5">{title}</p>}
          {description && <p className="text-body-sm text-muted-foreground">{description}</p>}
        </figcaption>
      )}
      {loading ? (
        <LoadingState label="Loading chart…" className="p-0">
          <Skeleton className={cn("h-64 sm:h-72", plotClassName)} />
        </LoadingState>
      ) : errorState ? (
        <ErrorState {...errorState} />
      ) : empty ? (
        <EmptyState title={emptyLabel} />
      ) : (
        <>
          <div className={cn("h-64 min-w-0 sm:h-72", plotClassName)}>{children}</div>
          {legend}
          {alternative}
        </>
      )}
    </figure>
  );
}
