"use client";

import { BookOpen, FlaskConical, Users } from "lucide-react";
import { BarChart } from "@/components/charts/bar-chart";
import { DonutChart, type DonutDatum } from "@/components/charts/donut-chart";
import { HorizontalBarChart } from "@/components/charts/horizontal-bar-chart";
import { StatCard } from "@/components/charts/stat-card";
import { ErrorState } from "@/components/shared/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminResearchAnalytics } from "@/features/analytics/hooks/use-analytics";
import type { AdminResearchAnalyticsParams } from "@/features/analytics/types";
import { formatAnalyticsYearScope, formatCoveragePercent } from "@/features/analytics/utils";
import { PUBLICATION_TYPE_LABELS } from "@/features/publications/constants";

export interface InstitutionalResearchTabProps {
  params: AdminResearchAnalyticsParams;
}

export function InstitutionalResearchTab({ params }: InstitutionalResearchTabProps) {
  const query = useAdminResearchAnalytics(params);
  const data = query.data;

  if (query.isLoading) {
    return (
      <div role="status" className="space-y-6" aria-label="Loading institutional research output analytics">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-32 w-full rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
    );
  }

  if (query.isError || !data) {
    return (
      <ErrorState
        title="Unable to load institutional research output"
        description={
          query.error instanceof Error
            ? query.error.message
            : "Research output analytics could not be retrieved."
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Unique verified publications"
          value={data.summary.uniqueVerifiedPublications}
          description={`Deduplicated verified publications (${formatAnalyticsYearScope(data.scope)})`}
          icon={<BookOpen className="size-5" />}
        />
        <StatCard
          label="Internal authorship contributions"
          value={data.summary.internalAuthorshipContributions}
          description="Distinct (publication, internal academic staff) authorship attributions"
          icon={<Users className="size-5" />}
        />
        <StatCard
          label="Scoped staff participation"
          value={`${data.summary.scopedStaffWithVerifiedPublications} / ${data.summary.scopedStaffCount}`}
          description={`${data.summary.scopedStaffWithZeroVerifiedPublications} scoped staff with zero qualifying publications`}
          icon={<Users className="size-5" />}
        />
        <StatCard
          label="Classification coverage"
          value={
            data.summary.classificationCoverage.isApplicable
              ? formatCoveragePercent(data.summary.classificationCoverage.coverageRatio)
              : "N/A"
          }
          description={
            data.summary.classificationCoverage.isApplicable
              ? `${data.summary.classifiedPublications} of ${data.summary.uniqueVerifiedPublications} verified works have confirmed areas`
              : "No qualifying verified publications in scope"
          }
          icon={<FlaskConical className="size-5" />}
        />
      </div>

      {/* Annual Trend + Publication Types */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <BarChart
            title={`Verified publication trend (${data.scope.startYear}–${data.scope.endYear})`}
            description="Unique verified publications grouped by original publication year."
            accessibleLabel="Institutional verified publications by year"
            data={data.annualTrend.map((point) => ({
              year: String(point.year),
              count: point.count
            }))}
            categoryKey="year"
            categoryLabel="Publication year"
            series={[{ dataKey: "count", label: "Unique verified publications" }]}
            formatValue={(value) => String(Math.round(value))}
            emptyLabel="No verified publications in this scope"
          />
        </div>

        <div className="min-w-0 lg:col-span-5">
          <DonutChart
            title="Publication types"
            description="Mutually exclusive breakdown summing to the unique verified publication total."
            accessibleLabel="Verified publications by publication type"
            data={data.publicationTypes.map(
              (item): DonutDatum => ({
                label: PUBLICATION_TYPE_LABELS[item.type] ?? item.type,
                value: item.count
              })
            )}
            formatValue={(value) => String(Math.round(value))}
            emptyLabel="No verified publications in this scope"
          />
        </div>
      </div>

      {/* Faculty & Department Participation (Overlapping) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-6">
          <HorizontalBarChart
            title="Verified publication participation by faculty"
            description="Distinct verified publications involving at least one internal author affiliated with each faculty."
            overlapNote="Faculty participation totals may overlap when co-authors belong to multiple faculties and do not sum to unique institutional publications. Attributed using current recorded affiliations."
            accessibleLabel="Verified publication participation by faculty"
            data={data.facultyParticipation.map((f) => ({
              label: f.isActive ? f.name : `${f.name} (Archived)`,
              value: f.publicationCount
            }))}
            categoryLabel="Faculty"
            valueLabel="Distinct verified publications"
            emptyLabel="No faculty participation in this scope"
          />
        </div>

        <div className="min-w-0 lg:col-span-6">
          <HorizontalBarChart
            title="Verified publication participation by department"
            description="Distinct verified publications involving at least one internal author affiliated with each department."
            overlapNote="Department counts may overlap across multi-department papers. Attributed using current recorded affiliations."
            accessibleLabel="Verified publication participation by department"
            data={data.departmentParticipation.map((d) => ({
              label: d.isActive ? d.name : `${d.name} (Archived)`,
              value: d.publicationCount
            }))}
            categoryLabel="Department"
            valueLabel="Distinct verified publications"
            color="chart-2"
            emptyLabel="No department participation in this scope"
          />
        </div>
      </div>
    </div>
  );
}
