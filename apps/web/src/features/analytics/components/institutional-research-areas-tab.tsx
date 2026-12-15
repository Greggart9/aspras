"use client";

import { useState } from "react";
import { BookOpen, FlaskConical, Layers, Tag } from "lucide-react";
import { HorizontalBarChart } from "@/components/charts/horizontal-bar-chart";
import { LineChart } from "@/components/charts/line-chart";
import { StatCard } from "@/components/charts/stat-card";
import type { ChartSeries } from "@/components/charts/chart-types";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { useAdminResearchAreasAnalytics } from "@/features/analytics/hooks/use-analytics";
import type { AdminResearchAnalyticsParams } from "@/features/analytics/types";
import { formatAnalyticsYearScope, formatCoveragePercent } from "@/features/analytics/utils";

interface AreaTrendRow {
  year: string;
  area0?: number;
  area1?: number;
  area2?: number;
  area3?: number;
  area4?: number;
}

const TREND_KEYS = ["area0", "area1", "area2", "area3", "area4"] as const;

export interface InstitutionalResearchAreasTabProps {
  params: AdminResearchAnalyticsParams;
}

export function InstitutionalResearchAreasTab({ params }: InstitutionalResearchAreasTabProps) {
  const query = useAdminResearchAreasAnalytics(params);
  const [showAllAreas, setShowAllAreas] = useState(false);
  const data = query.data;

  if (query.isLoading) {
    return (
      <div role="status" className="space-y-6" aria-label="Loading institutional research area analytics">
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
        title="Unable to load research area analytics"
        description={
          query.error instanceof Error
            ? query.error.message
            : "Research area analytics could not be retrieved right now."
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  const topAreas = data.annualAreaTrends.topAreas.slice(0, TREND_KEYS.length);
  const trendData: AreaTrendRow[] = data.annualAreaTrends.years.map((year, yearIdx) => {
    const row: AreaTrendRow = { year: String(year) };
    topAreas.forEach((area, areaIdx) => {
      const key = TREND_KEYS[areaIdx];
      if (key) {
        row[key] = area.series[yearIdx]?.count ?? 0;
      }
    });
    return row;
  });

  const trendSeries: ChartSeries<AreaTrendRow>[] = topAreas.map((area, idx) => ({
    dataKey: TREND_KEYS[idx]!,
    label: area.isActive ? area.name : `${area.name} (Archived)`
  }));

  const visibleAreas = showAllAreas ? data.distribution : data.distribution.slice(0, 12);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Unique verified publications"
          value={data.summary.uniqueVerifiedPublications}
          description={`Qualifying verified publications (${formatAnalyticsYearScope(data.scope)})`}
          icon={<BookOpen className="size-5" />}
        />
        <StatCard
          label="Classified publications"
          value={data.summary.classifiedPublications}
          description={`${data.summary.unclassifiedPublications} verified publications without effective confirmed areas`}
          icon={<Layers className="size-5" />}
        />
        <StatCard
          label="Classification coverage"
          value={
            data.summary.classificationCoverage.isApplicable
              ? formatCoveragePercent(data.summary.classificationCoverage.coverageRatio)
              : "N/A"
          }
          description="Coverage of confirmed classifications (not ML model accuracy)"
          icon={<FlaskConical className="size-5" />}
        />
        <StatCard
          label="Confirmed area assignments"
          value={data.summary.totalConfirmedAssignments}
          description={`Across ${data.summary.activeTaxonomyAreas} active taxonomy categories (unconfirmed suggestions excluded)`}
          icon={<Tag className="size-5" />}
        />
      </div>

      {/* Overlapping Area Distribution */}
      <HorizontalBarChart
        title="Confirmed research area distribution"
        description="Counts distinct verified publications per effective confirmed research area (manual and confirmed model classifications; archived areas retained for historical integrity)."
        overlapNote="Categories may overlap because one publication can hold multiple confirmed research areas and should not be summed as unique publications."
        accessibleLabel="Confirmed research areas across verified publications"
        data={visibleAreas.map((area) => ({
          label: area.isActive ? area.name : `${area.name} (Archived)`,
          value: area.publicationCount
        }))}
        categoryLabel="Research area"
        valueLabel="Distinct verified publications"
        color="chart-3"
        emptyLabel="No confirmed research classifications found in this scope"
      />

      {data.distribution.length > 12 && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowAllAreas((prev) => !prev)}
          >
            {showAllAreas
              ? "Show top 12 research areas"
              : `Inspect all ${data.distribution.length} research areas`}
          </Button>
        </div>
      )}

      {/* Annual Research Area Trend (Top 5) */}
      {trendSeries.length > 0 && trendData.length > 0 && (
        <LineChart
          title={`Top ${trendSeries.length} confirmed research areas by publication year (${data.scope.startYear}–${data.scope.endYear})`}
          description={
            data.annualAreaTrends.additionalAreaCount > 0
              ? `Displays the top ${trendSeries.length} areas for readability (${data.annualAreaTrends.additionalAreaCount} additional areas appear in the full distribution above and CSV export).`
              : "Counts distinct verified publications per confirmed area and publication year."
          }
          accessibleLabel="Confirmed research area trends over publication years"
          data={trendData}
          categoryKey="year"
          categoryLabel="Publication year"
          series={trendSeries}
          formatValue={(value) => String(Math.round(value))}
        />
      )}

      {/* Faculty Participation by Research Area */}
      <Card>
        <CardHeader>
          <CardTitle className="text-heading-4">Research area participation by faculty</CardTitle>
          <CardDescription>
            Distinct verified publications with confirmed research areas involving at least one
            internal author currently affiliated with each faculty.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.facultyBreakdown.length === 0 ? (
            <EmptyState
              title="No confirmed research area participation by faculty in this scope"
              description="Verified publications require effective confirmed classifications and internal author links to appear here."
            />
          ) : (
            <Table scrollLabel="Faculty research area breakdown table">
              <TableCaption className="sr-only">
                Confirmed research area participation grouped by current faculty
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Faculty</TableHead>
                  <TableHead scope="col">Confirmed research areas &amp; counts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.facultyBreakdown.map((fac) => (
                  <TableRow key={fac.facultyId}>
                    <TableCell className="align-top font-medium">{fac.facultyName}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {fac.areas.map((area) => (
                          <Badge key={area.areaId} variant="neutral" className="tabular-nums">
                            {area.areaName}: {area.publicationCount}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
