import { ArrowRight, BookOpen } from "lucide-react";
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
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
      className="bg-background py-12 md:py-16 lg:py-20"
    >
      <PageContainer className="space-y-8">
        <div className="max-w-3xl space-y-4">
          <p className="text-caption font-semibold uppercase tracking-wider text-primary">
            {site.institutionName
              ? `${site.institutionName} · University Academic Staff Directory`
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
            specialization, faculties, and verified scholarly contributions across the institution.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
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

        <AcademicStaffSearch
          faculties={faculties}
          expertiseShortcuts={expertiseShortcuts}
        />
      </PageContainer>
    </section>
  );
}
