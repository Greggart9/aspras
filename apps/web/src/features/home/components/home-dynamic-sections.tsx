"use client";

import { useState } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { ErrorState } from "@/components/shared/error-state";
import { Card, CardContent } from "@/components/ui/card";
import type { PublicHomepageData } from "@/features/home/types";
import { fetchPublicHomepage } from "@/services/public.service";
import { ExploreAcademicStaffSection } from "./explore-academic-staff-section";
import { ExploreExpertiseSection } from "./explore-expertise-section";
import { FacultiesSection } from "./faculties-section";
import { InstitutionalStatistics } from "./institutional-statistics";
import { ResearchContributionsSection } from "./research-contributions-section";

export interface HomeDynamicSectionsProps {
  initialData: PublicHomepageData | null;
}

/**
 * Renders server-fetched public homepage datasets immediately without client loading flicker,
 * and provides a clean recoverable retry state if the Express public API was temporarily unavailable.
 */
export function HomeDynamicSections({ initialData }: HomeDynamicSectionsProps) {
  const [data, setData] = useState<PublicHomepageData | null>(initialData);
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryFailed, setRetryFailed] = useState(initialData === null);

  async function handleRetry() {
    setIsRetrying(true);
    try {
      const fresh = await fetchPublicHomepage();
      setData(fresh);
      setRetryFailed(false);
    } catch {
      setRetryFailed(true);
    } finally {
      setIsRetrying(false);
    }
  }

  if (!data) {
    return (
      <section
        aria-label="Live academic directory data unavailable"
        className="border-t border-border bg-background py-section-spacing"
      >
        <PageContainer>
          <Card>
            <CardContent className="p-0">
              <ErrorState
                title="Live academic directory data is temporarily unavailable"
                description={
                  retryFailed
                    ? "We could not connect to the university academic staff directory service. Navigation and search shortcuts remain available."
                    : "Loading live university academic staff records..."
                }
                onRetry={() => void handleRetry()}
                isRetrying={isRetrying}
              />
            </CardContent>
          </Card>
        </PageContainer>
      </section>
    );
  }

  return (
    <>
      <InstitutionalStatistics statistics={data.statistics} />
      <ExploreAcademicStaffSection academicStaff={data.academicStaff} />
      <FacultiesSection faculties={data.faculties} />
      <ExploreExpertiseSection
        expertiseAreas={data.expertiseAreas}
        researchAreas={data.researchAreas}
      />
      <ResearchContributionsSection
        publications={data.recentPublications}
        totalVerifiedPublications={data.statistics.verifiedPublications}
      />
    </>
  );
}
