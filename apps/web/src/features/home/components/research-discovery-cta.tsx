import { ArrowRight, BookOpen } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";

export function ResearchDiscoveryCta() {
  return (
    <section
      aria-labelledby="staff-discovery-cta-heading"
      className="border-t border-border bg-surface py-12 md:py-16"
    >
      <PageContainer>
        <div className="flex flex-col items-start justify-between gap-6 rounded-lg border border-cta-border bg-cta-surface p-7 text-cta-foreground shadow-sm sm:p-10 lg:flex-row lg:items-center dark:border-t-2 dark:border-t-accent-editorial/70">
          <div className="max-w-2xl space-y-2.5">
            <h2
              id="staff-discovery-cta-heading"
              className="font-serif text-heading-2 font-medium tracking-tight text-cta-foreground md:text-display-sm"
            >
              Discover the academic expertise within your university.
            </h2>
            <p className="text-body-md text-cta-muted">
              Search university faculty by department, qualification, or specialization, and
              explore verified scholarly contributions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              asChild
              size="lg"
              className="bg-cta-foreground text-cta-surface not-disabled:hover:bg-cta-foreground/90"
            >
              <Link href={routes.staffDirectory}>
                Explore academic staff
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="border-cta-border bg-transparent text-cta-foreground not-disabled:hover:border-cta-foreground/40 not-disabled:hover:bg-cta-foreground/10"
            >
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
