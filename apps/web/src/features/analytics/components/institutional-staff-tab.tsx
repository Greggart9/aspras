"use client";

import { BookOpen, Globe, GraduationCap, Users } from "lucide-react";
import { BarChart } from "@/components/charts/bar-chart";
import { HorizontalBarChart } from "@/components/charts/horizontal-bar-chart";
import { StatCard } from "@/components/charts/stat-card";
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
import { useAdminStaffAnalytics } from "@/features/analytics/hooks/use-analytics";
import type { AdminStaffAnalyticsParams } from "@/features/analytics/types";

export interface InstitutionalStaffTabProps {
  params: AdminStaffAnalyticsParams;
}

export function InstitutionalStaffTab({ params }: InstitutionalStaffTabProps) {
  const query = useAdminStaffAnalytics(params);
  const data = query.data;

  if (query.isLoading) {
    return (
      <div role="status" className="space-y-6" aria-label="Loading institutional staff analytics">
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
        title="Unable to load academic staff analytics"
        description={
          query.error instanceof Error
            ? query.error.message
            : "Staff analytics could not be retrieved right now."
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Staff Population Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Scoped academic staff"
          value={data.summary.totalAcademicStaff}
          description={`${data.summary.activeAcademicStaff} active · ${data.summary.invitedAcademicStaff} invited · ${data.summary.inactiveAcademicStaff} inactive`}
          icon={<Users className="size-5" />}
        />
        <StatCard
          label="Publicly discoverable"
          value={data.summary.publiclyDiscoverableStaff}
          description="Active staff with public profile visibility enabled"
          icon={<Globe className="size-5" />}
        />
        <StatCard
          label="Staff with verified publications"
          value={data.summary.staffWithVerifiedPublications}
          description={`${data.summary.staffWithZeroVerifiedPublications} staff without verified publications (fully retained)`}
          icon={<BookOpen className="size-5" />}
        />
        <StatCard
          label="Recorded qualifications"
          value={data.qualifications.totalQualificationRecords}
          description={`${data.qualifications.staffWithQualificationCount} staff have ≥1 qualification · ${data.qualifications.staffWithoutQualificationCount} none recorded`}
          icon={<GraduationCap className="size-5" />}
        />
      </div>

      {/* Faculty & Rank Distributions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-6">
          <HorizontalBarChart
            title="Academic staff by current faculty"
            description="Mutually exclusive current faculty affiliation totals reconciling to scoped academic staff."
            accessibleLabel="Academic staff count by faculty"
            data={data.byFaculty.map((f) => ({
              label: f.isActive ? f.name : `${f.name} (Archived)`,
              value: f.staffCount
            }))}
            categoryLabel="Faculty"
            valueLabel="Academic staff"
            emptyLabel="No academic staff match the current filters"
          />
        </div>

        <div className="min-w-0 lg:col-span-6">
          <BarChart
            title="Academic staff by rank"
            description="Current official rank distribution across scoped staff."
            accessibleLabel="Academic staff count by rank"
            data={data.byRank.map((r) => ({ rank: r.rank, count: r.count }))}
            categoryKey="rank"
            categoryLabel="Academic rank"
            series={[{ dataKey: "count", label: "Academic staff" }]}
            formatValue={(value) => String(Math.round(value))}
            emptyLabel="No academic staff match the current filters"
          />
        </div>
      </div>

      {/* Department Breakdown & Highest Recorded Qualification */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-6">
          <HorizontalBarChart
            title="Academic staff by current department"
            description="Current department headcounts (excludes administrator accounts)."
            accessibleLabel="Academic staff count by department"
            data={data.byDepartment.map((d) => ({
              label: d.isActive ? d.name : `${d.name} (Archived)`,
              value: d.staffCount
            }))}
            categoryLabel="Department"
            valueLabel="Academic staff"
            color="chart-2"
            emptyLabel="No department records match the current filters"
          />
        </div>

        <div className="min-w-0 lg:col-span-6">
          <HorizontalBarChart
            title="Highest recorded qualification per staff member"
            description="Each staff member is counted once under their highest recorded qualification category; original qualification strings remain preserved."
            accessibleLabel="Highest recorded qualification per staff member"
            data={data.qualifications.distribution.map((q) => ({
              label: q.label,
              value: q.staffCount
            }))}
            categoryLabel="Highest qualification tier"
            valueLabel="Academic staff"
            color="chart-3"
            emptyLabel="No staff records match the current filters"
          />
        </div>
      </div>

      {/* Specializations (Overlapping) & Profile Completeness Missing Sections */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-6">
          <HorizontalBarChart
            title="Declared academic specializations"
            description="Distinct staff members declaring each area of specialization (top 15)."
            overlapNote="Categories may overlap because staff members can declare multiple specializations."
            accessibleLabel="Academic staff by declared specialization"
            data={data.specializations.slice(0, 15).map((s) => ({
              label: s.specialization,
              value: s.staffCount
            }))}
            categoryLabel="Specialization"
            valueLabel="Academic staff"
            color="chart-6"
            emptyLabel="No specializations declared in this scope"
          />
        </div>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-heading-4">
              Profile completeness &amp; section gaps
            </CardTitle>
            <CardDescription>
              Distribution across presentational completeness buckets and count of scoped staff
              currently missing each recorded profile section.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {data.profileCompleteness.buckets.map((bucket) => (
                <div
                  key={bucket.key}
                  className="rounded-lg border border-border bg-muted/40 p-3 text-center"
                >
                  <p className="text-caption text-muted-foreground">{bucket.label}</p>
                  <p className="mt-1 text-heading-3 tabular-nums">{bucket.count}</p>
                </div>
              ))}
            </div>

            <Table scrollLabel="Missing profile sections summary">
              <TableCaption className="sr-only">
                Profile section completion gaps across scoped staff
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Profile section</TableHead>
                  <TableHead scope="col" className="text-right">
                    Staff missing section
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.profileCompleteness.missingSections.map((section) => (
                  <TableRow key={section.key}>
                    <TableCell className="font-medium">{section.label}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      <Badge variant={section.missingStaffCount === 0 ? "success" : "neutral"}>
                        {section.missingStaffCount}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
