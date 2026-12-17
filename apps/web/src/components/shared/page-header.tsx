import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps extends Omit<ComponentProps<"header">, "title" | "children"> {
  title: ReactNode;
  description?: ReactNode;
  breadcrumbs?: ReactNode;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  headingAs?: "h1" | "h2" | "h3";
}

export function PageHeader({
  title, description, breadcrumbs, primaryAction, secondaryAction, headingAs: Heading = "h1", className, ...props
}: PageHeaderProps) {
  return (
    <header className={cn("space-y-3", className)} {...props}>
      {breadcrumbs}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <Heading className="wrap-anywhere font-serif text-heading-1 font-medium tracking-tight">{title}</Heading>
          {description != null && <div className="max-w-reading text-body-lg text-muted-foreground">{description}</div>}
        </div>
        {(primaryAction || secondaryAction) && (
          <div className="flex flex-wrap items-center gap-2">
            {secondaryAction}
            {primaryAction}
          </div>
        )}
      </div>
    </header>
  );
}
