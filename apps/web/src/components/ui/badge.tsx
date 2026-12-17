import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const neutralBadge = "border-border bg-muted text-muted-foreground";

export const badgeVariants = cva(
  "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[0.6875rem] leading-4 font-medium sm:text-caption transition-surface duration-fast",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-border/70 bg-secondary text-secondary-foreground",
        outline: "border-border-strong/60 bg-surface-raised text-foreground",
        editorial: "border-accent-editorial/35 bg-accent text-accent-editorial-ink",
        muted: neutralBadge,
        neutral: neutralBadge,
        success: "border-success-border bg-success-background text-success-foreground",
        warning: "border-warning-border bg-warning-background text-warning-foreground",
        info: "border-info-border bg-info-background text-info-foreground",
        destructive: "border-destructive-border bg-destructive-background text-destructive-foreground"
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
