import { ArrowRight, BookOpen } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { PageContainer } from "@/components/layout/page-container";
import { PageReveal } from "@/components/motion/page-reveal";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { site } from "@/config/site";
import type { PublicExpertiseArea, PublicFacultyCardData } from "@/features/home/types";
import { AcademicStaffSearch } from "./academic-staff-search";

export interface HeroSectionProps {
  faculties: PublicFacultyCardData[];
  expertiseShortcuts: PublicExpertiseArea[];
}

export function HeroSection({ faculties, expertiseShortcuts }: HeroSectionProps) {
  return (
    <section
      aria-labelledby="homepage-hero-heading"
      className="bg-background py-10 md:py-14 lg:py-16"
    >
      <PageContainer>
        <PageReveal className="space-y-8">
          <div className="max-w-3xl space-y-4">
            <p className="text-body-sm font-medium text-primary">
              {site.institutionName
                ? `${site.institutionName} · Academic Staff Directory`
                : "University Academic Staff Directory"}
            </p>

            <h1
              id="homepage-hero-heading"
              className="text-heading-1 font-semibold tracking-tight text-foreground md:text-display-sm lg:text-display-md"
            >
              Find academic staff. Discover their expertise.
            </h1>

            <p className="max-w-2xl text-body-lg text-muted-foreground">
              Explore official university academic staff profiles, qualifications, areas of
              specialization, faculties, and verified scholarly contributions.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button asChild className="group">
                <Link href={routes.staffDirectory}>
                  Explore academic staff
                  <ArrowRight aria-hidden="true" className="size-4 transition-transform duration-fast group-hover:translate-x-0.5" />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={routes.publicPublications}>
                  <BookOpen aria-hidden="true" className="size-4" />
                  Browse publications
                </Link>
              </Button>
            </div>
          </div>

          <AcademicStaffSearch
            faculties={faculties}
            expertiseShortcuts={expertiseShortcuts}
          />
        </PageReveal>
      </PageContainer>
    </section>
  );
}
