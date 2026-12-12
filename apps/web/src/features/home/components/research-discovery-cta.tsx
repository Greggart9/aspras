import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";

export function ResearchDiscoveryCta() {
  return (
    <section
      aria-labelledby="research-cta-heading"
      className="border-t border-border bg-background py-section-spacing"
    >
      <PageContainer>
        <div className="flex flex-col items-start justify-between gap-6 rounded-lg border border-border bg-surface-raised p-6 sm:p-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2">
            <h2 id="research-cta-heading" className="text-heading-2 text-foreground">
              Discover your next research collaboration
            </h2>
            <p className="text-body-md text-muted-foreground">
              Explore academic expertise and verified scholarly contributions across the university.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button asChild size="lg">
              <Link href={routes.staffDirectory}>
                Explore researchers
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link href={routes.publicPublications}>
                <BookOpen aria-hidden="true" className="size-4" />
                Browse publications
              </Link>
            </Button>
          </div>
        </div>
      </PageContainer>
    </section>
  );
}
