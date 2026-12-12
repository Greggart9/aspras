import type { ReactNode } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { cn } from "@/lib/utils";

export interface PublicSectionProps {
  id?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  muted?: boolean;
  children: ReactNode;
  className?: string;
}

export function PublicSection({
  id,
  title,
  description,
  action,
  muted = false,
  children,
  className
}: PublicSectionProps) {
  const headingId = id ? `${id}-heading` : undefined;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        "border-t border-border py-section-spacing",
        muted ? "bg-surface" : "bg-background",
        className
      )}
    >
      <PageContainer className="space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-2xl space-y-2">
            <h2 id={headingId} className="text-heading-2 text-foreground">
              {title}
            </h2>
            {description && (
              <p className="text-body-md text-muted-foreground">{description}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
        {children}
      </PageContainer>
    </section>
  );
}
