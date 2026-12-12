import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva("flex items-start gap-3 rounded-lg border p-4 text-body-md", {
  variants: {
    variant: {
      default: "border-border bg-muted text-foreground",
      success: "border-success-border bg-success-background text-success-foreground",
      warning: "border-warning-border bg-warning-background text-warning-foreground",
      destructive: "border-destructive-border bg-destructive-background text-destructive-foreground",
      info: "border-info-border bg-info-background text-info-foreground"
    }
  },
  defaultVariants: { variant: "default" }
});

export function Alert({ className, variant, ...props }: ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return <div className={cn(alertVariants({ variant }), className)} {...props} />;
}

export function AlertTitle({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("font-semibold", className)} {...props} />;
}

export function AlertDescription({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("text-body-sm", className)} {...props} />;
}
