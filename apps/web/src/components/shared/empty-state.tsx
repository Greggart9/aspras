import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface EmptyStateProps extends Omit<ComponentProps<"div">, "title" | "children"> {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  headingAs?: "p" | "h1" | "h2" | "h3";
}

export function EmptyState({ title, description, icon, primaryAction, secondaryAction, headingAs: Heading = "p", className, ...props }:
  EmptyStateProps) {
  return (
    <div className={cn("grid min-w-0 justify-items-center gap-3 px-card-padding py-8 text-center", className)} {...props}>
      {icon && <span aria-hidden="true" className="grid size-9 place-items-center rounded-md border border-border/70 bg-muted/60 text-muted-foreground">{icon}</span>}
      <div className="min-w-0 space-y-1">
        <Heading className={cn("wrap-anywhere", Heading === "h1" ? "text-heading-2" : "text-heading-5")}>{title}</Heading>
        {description != null && <div className="max-w-reading text-body-sm text-muted-foreground">{description}</div>}
      </div>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          {primaryAction}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
