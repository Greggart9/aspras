"use client";

import { useState } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { ErrorState } from "@/components/shared/error-state";
import { Card, CardContent } from "@/components/ui/card";
import type { PublicHomepageData } from "@/features/home/types";
import { fetchPublicHomepage } from "@/services/public.service";
import { FacultiesSection } from "./faculties-section";
import { FeaturedResearchersSection } from "./featured-researchers-section";
import { InstitutionalStatistics } from "./institutional-statistics";
import { RecentPublicationsSection } from "./recent-publications-section";
import { ResearchAreasSection } from "./research-areas-section";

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
        aria-label="Live research data unavailable"
        className="border-t border-border bg-background py-section-spacing"
      >
        <PageContainer>
          <Card>
            <CardContent className="p-0">
              <ErrorState
                title="Live research data is temporarily unavailable"
                description={
                  retryFailed
                    ? "We could not connect to the university research directory service. Navigation and search shortcuts remain available."
                    : "Loading live university research records..."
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
      <ResearchAreasSection researchAreas={data.researchAreas} />
      <FeaturedResearchersSection researchers={data.featuredResearchers} />
      <RecentPublicationsSection publications={data.recentPublications} />
      <FacultiesSection faculties={data.faculties} />
    </>
  );
}
