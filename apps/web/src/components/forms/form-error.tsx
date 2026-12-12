import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function FormError({ className, ...props }: ComponentProps<"p">) {
  return <p role="alert" className={cn("text-body-sm text-destructive", className)} {...props} />;
}
