import { GraduationCap } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";

export function AuthBrandPanel() {
  return (
    <aside
      aria-label="About ASPRAS"
      className="hidden min-w-0 items-center border-r border-cta-border bg-cta-surface px-page-padding py-section-spacing text-cta-foreground lg:flex"
    >
      <PageContainer width="form" padding="none" spacing="section">
        <span
          aria-hidden="true"
          className="inline-flex size-12 items-center justify-center rounded-lg border border-accent-editorial/40 bg-accent-editorial/10 text-accent-editorial"
        >
          <GraduationCap className="size-6" />
        </span>
        <div className="space-y-3 border-t border-cta-border pt-6">
          <h2 className="wrap-anywhere font-serif text-display-sm font-medium tracking-tight">
            Academic staff profiling and research analytics
          </h2>
          <p className="max-w-sm text-body-md leading-relaxed text-cta-muted">
            Maintain verified faculty profiles, academic qualifications, areas of specialization,
            and scholarly publications across the institution.
          </p>
        </div>
      </PageContainer>
    </aside>
  );
}
