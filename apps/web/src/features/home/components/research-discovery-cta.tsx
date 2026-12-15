import { ArrowRight, BookOpen } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";

export function ResearchDiscoveryCta() {
  return (
    <section
      aria-labelledby="staff-discovery-cta-heading"
      className="border-t border-border bg-surface py-section-spacing"
    >
      <PageContainer>
        <div className="flex flex-col items-start justify-between gap-6 rounded-lg border border-border bg-surface-raised p-6 sm:p-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <h2 id="staff-discovery-cta-heading" className="text-heading-2 text-foreground">
              Discover the academic expertise within your university.
            </h2>
            <p className="text-body-md text-muted-foreground">
              Search university academic staff by department, qualification, or specialization, and
              explore verified scholarly contributions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href={routes.staffDirectory}>
                Explore academic staff
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href={routes.publicPublications}>
                <BookOpen aria-hidden="true" className="size-4" />
                Browse research publications
              </Link>
            </Button>
          </div>
        </div>
      </PageContainer>
    </section>
  );
}
