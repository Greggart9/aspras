import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const neutralBadge = "border-border/80 bg-muted/80 text-muted-foreground";

export const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2 py-0.5 text-caption font-medium transition-surface duration-fast",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border/90 bg-background text-foreground",
        muted: neutralBadge,
        neutral: neutralBadge,
        success: "border-success/25 bg-success-background text-success-foreground",
        warning: "border-warning/25 bg-warning-background text-warning-foreground",
        info: "border-info/25 bg-info-background text-info-foreground",
        destructive: "border-destructive/25 bg-destructive-background text-destructive-foreground"
      }
    },
    defaultVariants: {
      variant: "default"
    }
  }
);

export function Badge({
  className,
  variant,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
