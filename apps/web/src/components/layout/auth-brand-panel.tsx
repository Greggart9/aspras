import { GraduationCap } from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";

export function AuthBrandPanel() {
  return (
    <aside
      aria-label="About ASPRAS"
      className="hidden min-w-0 items-center border-r border-border/20 bg-primary px-page-padding py-section-spacing text-primary-foreground lg:flex"
    >
      <PageContainer width="form" padding="none" className="space-y-5">
        <span
          aria-hidden="true"
          className="inline-flex size-12 items-center justify-center rounded-lg border border-primary-foreground/30 bg-primary-foreground/10"
        >
          <GraduationCap className="size-6" />
        </span>
        <div className="space-y-3 border-t border-primary-foreground/20 pt-5">
          <h2 className="wrap-anywhere text-heading-1 font-semibold">
            Academic staff profiling and research analytics
          </h2>
          <p className="max-w-sm text-body-md leading-relaxed text-primary-foreground/85">
            Maintain verified faculty profiles, academic qualifications, areas of specialization,
            and scholarly publications across the institution.
          </p>
        </div>
      </PageContainer>
    </aside>
  );
}
