"use client";

import { formatAnalyticsYearScope } from "@/features/analytics/utils";
import { BookOpen, Building2, GitBranch, Users } from "lucide-react";
import Link from "next/link";
import { HorizontalBarChart } from "@/components/charts/horizontal-bar-chart";
import { StatCard } from "@/components/charts/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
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
import { useAdminCollaborationAnalytics } from "@/features/analytics/hooks/use-analytics";
import type { AdminResearchAnalyticsParams } from "@/features/analytics/types";

export interface InstitutionalCollaborationTabProps {
  params: AdminResearchAnalyticsParams;
}

export function InstitutionalCollaborationTab({ params }: InstitutionalCollaborationTabProps) {
  const query = useAdminCollaborationAnalytics(params);
  const data = query.data;

  if (query.isLoading) {
    return (
      <div role="status" className="space-y-6" aria-label="Loading institutional collaboration analytics">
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
        title="Unable to load institutional collaboration analytics"
        description={
          query.error instanceof Error
            ? query.error.message
            : "Collaboration analytics could not be retrieved right now."
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Multi-author verified publications"
          value={data.summary.multiInternalAuthorPublications}
          description={`Of ${data.summary.uniqueQualifyingPublications} qualifying verified publications`}
          icon={<BookOpen className="size-5" />}
        />
        <StatCard
          label="Distinct co-author pairs"
          value={data.summary.distinctCoAuthorPairs}
          description={`Undirected internal pairs across ${data.summary.distinctParticipatingStaff} participating staff (recommendations excluded)`}
          icon={<Users className="size-5" />}
        />
        <StatCard
          label="Cross-department publications"
          value={data.summary.crossDepartmentPublications}
          description="Verified works involving ≥2 distinct current internal departments"
          icon={<Building2 className="size-5" />}
        />
        <StatCard
          label="Cross-faculty publications"
          value={data.summary.crossFacultyPublications}
          description="Verified works involving ≥2 distinct current internal faculties"
          icon={<GitBranch className="size-5" />}
        />
      </div>

      {/* Cross-Unit Shared Publication Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-6">
          <HorizontalBarChart
            title="Shared verified works between departments"
            description="Cross-department publication pairs (each shared work counts once per department pair; uses current recorded staff affiliations)."
            accessibleLabel="Cross-department shared verified publication pairs"
            data={data.crossDepartmentUnitPairs.map((pair) => ({
              label: `${pair.unitAName} ↔ ${pair.unitBName}`,
              value: pair.sharedPublications
            }))}
            categoryLabel="Department pair"
            valueLabel="Shared verified publications"
            color="chart-2"
            emptyLabel="No cross-department verified publications in this scope"
          />
        </div>

        <div className="min-w-0 lg:col-span-6">
          <HorizontalBarChart
            title="Shared verified works between faculties"
            description="Cross-faculty publication pairs (uses organizational affiliation as a descriptive proxy rather than proof of scientific interdisciplinarity)."
            accessibleLabel="Cross-faculty shared verified publication pairs"
            data={data.crossFacultyUnitPairs.map((pair) => ({
              label: `${pair.unitAName} ↔ ${pair.unitBName}`,
              value: pair.sharedPublications
            }))}
            categoryLabel="Faculty pair"
            valueLabel="Shared verified publications"
            color="chart-4"
            emptyLabel="No cross-faculty verified publications in this scope"
          />
        </div>
      </div>

      {/* Top Co-Author Pairs Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-heading-4">Recorded internal co-author pairs</CardTitle>
          <CardDescription>
            Undirected co-authorship pairs derived strictly from verified publication authorship (
            {formatAnalyticsYearScope(data.scope)}). Includes all internal co-authors on
            qualifying publications. Phase 16 collaborator recommendations never appear here.
            {data.topPairsTruncated
              ? ` Showing top ${data.topCoAuthorPairs.length} of ${data.topPairsTotal} pairs.`
              : ""}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.topCoAuthorPairs.length === 0 ? (
            <EmptyState
              icon={<Users aria-hidden="true" className="size-5" />}
              title="No recorded internal co-authorship pairs in this scope"
              description="Co-authorship pairs appear when at least two internal academic staff members are listed on a verified publication."
            />
          ) : (
            <Table scrollLabel="Recorded internal co-author pairs table">
              <TableCaption className="sr-only">
                Canonical undirected internal co-author pairs and shared verified publication counts
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Colleague A</TableHead>
                  <TableHead scope="col">Colleague B</TableHead>
                  <TableHead scope="col">Organizational scope</TableHead>
                  <TableHead scope="col" className="text-right">
                    Shared verified works
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.topCoAuthorPairs.map((pair) => (
                  <TableRow key={pair.pairKey}>
                    <TableCell>
                      <div className="space-y-0.5">
                        {pair.staffA.publicProfileId ? (
                          <Link
                            href={`/staff/${pair.staffA.publicProfileId}`}
                            className="font-medium text-link hover:underline"
                          >
                            {pair.staffA.displayName}
                          </Link>
                        ) : (
                          <span className="font-medium">{pair.staffA.displayName}</span>
                        )}
                        <p className="text-caption text-muted-foreground">
                          {pair.staffA.departmentName} · {pair.staffA.facultyName}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5">
                        {pair.staffB.publicProfileId ? (
                          <Link
                            href={`/staff/${pair.staffB.publicProfileId}`}
                            className="font-medium text-link hover:underline"
                          >
                            {pair.staffB.displayName}
                          </Link>
                        ) : (
                          <span className="font-medium">{pair.staffB.displayName}</span>
                        )}
                        <p className="text-caption text-muted-foreground">
                          {pair.staffB.departmentName} · {pair.staffB.facultyName}
                        </p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {pair.isCrossFaculty ? (
                          <Badge variant="info">Cross-faculty</Badge>
                        ) : pair.isCrossDepartment ? (
                          <Badge variant="neutral">Cross-department</Badge>
                        ) : (
                          <Badge variant="neutral">Same department</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {pair.sharedPublications}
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
