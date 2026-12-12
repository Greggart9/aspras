import type { ComponentProps } from "react";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export function LoadingState({ label = "Loading…", className, children, ...props }:
  ComponentProps<"div"> & { label?: string }) {
  return (
    <div className={cn("grid grid-cols-1 gap-3 p-card-padding text-loading-foreground", className)} {...props}>
      <p role="status" className="flex items-center gap-2">
        {!children && <Spinner />}
        {label}
      </p>
      {children && <div aria-hidden="true" className="grid grid-cols-1 gap-2">{children}</div>}
    </div>
  );
}
