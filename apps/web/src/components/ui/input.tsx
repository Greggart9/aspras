import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn("field-control min-h-minimum-control-height", className)}
      {...props}
    />
  );
}
