"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { routes } from "@/config/routes";
import { useAdminAnalyticsFilterOptions } from "@/features/analytics/hooks/use-analytics";
import type { AdminAnalyticsFilterState, AdminAnalyticsTab } from "@/features/analytics/types";
import {
  buildAdminAnalyticsUrl,
  parseAdminAnalyticsSearchParams,
  toAdminResearchQueryParams,
  toAdminStaffQueryParams
} from "@/features/analytics/utils";
import { AnalyticsExportMenu } from "./analytics-export-menu";
import { AnalyticsFilterBar } from "./analytics-filter-bar";
import { InstitutionalCollaborationTab } from "./institutional-collaboration-tab";
import { InstitutionalIntelligenceTab } from "./institutional-intelligence-tab";
import { InstitutionalResearchAreasTab } from "./institutional-research-areas-tab";
import { InstitutionalResearchTab } from "./institutional-research-tab";
import { InstitutionalStaffTab } from "./institutional-staff-tab";

export function InstitutionalAnalytics() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const state = parseAdminAnalyticsSearchParams(searchParams);
  const filterOptionsQuery = useAdminAnalyticsFilterOptions();

  function updateState(next: AdminAnalyticsFilterState) {
    router.replace(buildAdminAnalyticsUrl(next), { scroll: false });
  }

  function clearFilters() {
    updateState({
      tab: state.tab,
      accountStatus: "all"
    });
  }

  const staffParams = toAdminStaffQueryParams(state);
  const researchParams = toAdminResearchQueryParams(state);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Institutional analytics"
        description="University-wide descriptive analytics across academic staff profiling, verified research contributions, confirmed research areas, recorded collaboration, and intelligence coverage."
        primaryAction={<AnalyticsExportMenu state={state} />}
        secondaryAction={
          <Button asChild variant="outline" size="sm">
            <Link href={routes.admin.overview}>Back to overview</Link>
          </Button>
        }
      />

      <AnalyticsFilterBar
        state={state}
        options={filterOptionsQuery.data}
        onApply={updateState}
        onClear={clearFilters}
      />

      <Tabs
        value={state.tab}
        onValueChange={(value) =>
          updateState({
            ...state,
            tab: value as AdminAnalyticsTab
          })
        }
      >
        <TabsList aria-label="Institutional analytics sections" className="w-full justify-start">
          <TabsTrigger value="staff">Academic staff</TabsTrigger>
          <TabsTrigger value="research">Research output</TabsTrigger>
          <TabsTrigger value="research-areas">Research areas</TabsTrigger>
          <TabsTrigger value="collaboration">Collaboration</TabsTrigger>
          <TabsTrigger value="intelligence">Intelligence coverage</TabsTrigger>
        </TabsList>

        <TabsContent value="staff">
          <InstitutionalStaffTab params={staffParams} />
        </TabsContent>

        <TabsContent value="research">
          <InstitutionalResearchTab params={researchParams} />
        </TabsContent>

        <TabsContent value="research-areas">
          <InstitutionalResearchAreasTab params={researchParams} />
        </TabsContent>

        <TabsContent value="collaboration">
          <InstitutionalCollaborationTab params={researchParams} />
        </TabsContent>

        <TabsContent value="intelligence">
          <InstitutionalIntelligenceTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
