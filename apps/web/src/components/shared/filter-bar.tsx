import type { ComponentProps } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface FilterBarProps extends ComponentProps<"div"> {
  activeCount?: number;
  onClear?: () => void;
  clearLabel?: string;
}

export function FilterBar({ children, className, activeCount, onClear, clearLabel = "Clear filters", ...props }: FilterBarProps) {
  return (
    <div {...props} className={cn("flex flex-wrap items-end gap-3", className)}>
      {children}
      {onClear && (
        <Button variant="outline" onClick={onClear} disabled={activeCount === 0}>
          {clearLabel}
        </Button>
      )}
      {activeCount !== undefined && activeCount > 0 && (
        <Badge variant="editorial" className="self-center">
          {activeCount} active
        </Badge>
      )}
    </div>
  );
}
