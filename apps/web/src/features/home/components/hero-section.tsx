import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import type { PublicResearchArea } from "@/features/home/types";
import { ResearchDiscoverySearch } from "./research-discovery-search";

export interface HeroSectionProps {
  shortcutAreas?: PublicResearchArea[];
}

export function HeroSection({ shortcutAreas = [] }: HeroSectionProps) {
  return (
    <section
      aria-labelledby="hero-heading"
      className="bg-surface-raised py-section-spacing"
    >
      <PageContainer className="space-y-8">
        <div className="max-w-3xl space-y-5">
          <p className="text-caption font-semibold tracking-wider text-primary uppercase">
            Academic research &amp; discovery
          </p>
          <h1 id="hero-heading" className="text-heading-1 text-foreground md:text-display-lg">
            Discover academic expertise. Explore meaningful research.
          </h1>
          <p className="max-w-2xl text-body-lg text-muted-foreground">
            Connect with academic researchers, discover verified scholarly publications and explore research across the university.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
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

        <div className="max-w-3xl">
          <ResearchDiscoverySearch shortcutAreas={shortcutAreas} />
        </div>
      </PageContainer>
    </section>
  );
}
