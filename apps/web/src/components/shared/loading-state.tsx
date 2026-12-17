import type { ComponentProps } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function LoadingState({ label = "Loading…", className, children, ...props }:
  ComponentProps<"div"> & { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className={cn("grid grid-cols-1 gap-3 p-card-padding", className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {children ? (
        <div aria-hidden="true" className="grid grid-cols-1 gap-2">{children}</div>
      ) : (
        <div aria-hidden="true" className="grid grid-cols-1 gap-2.5">
          <Skeleton className="h-5 w-48 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
    </div>
  );
}
