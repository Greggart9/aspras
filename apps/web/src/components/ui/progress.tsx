import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Progress({ className, ...props }: ComponentProps<"progress">) {
  return (
    <progress
      className={cn(
        "block h-2 w-full overflow-hidden rounded-full border border-input accent-primary [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary [&:not(:indeterminate)]:appearance-none [&:not(:indeterminate)]:bg-muted motion-reduce:[&:indeterminate]:appearance-none motion-reduce:[&:indeterminate]:bg-muted",
        className
      )}
      {...props}
    />
  );
}
