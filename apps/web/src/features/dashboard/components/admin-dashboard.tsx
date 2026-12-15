"use client";

import {
  BarChart3,
  BookOpen,
  Building2,
  FlaskConical,
  Globe,
  Layers,
  Users
} from "lucide-react";
import Link from "next/link";
import { BarChart } from "@/components/charts/bar-chart";
import { StatCard } from "@/components/charts/stat-card";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { useAdminDashboardSummary } from "@/features/analytics/hooks/use-analytics";
import { formatCoveragePercent } from "@/features/analytics/utils";
import { AdministrativeActionItems } from "./administrative-action-items";

export function AdminDashboard() {
  const query = useAdminDashboardSummary();
  const data = query.data;

  if (query.isLoading) {
    return (
      <div role="status" className="space-y-6" aria-label="Loading administrator dashboard">
        <Skeleton className="h-24 w-full rounded-lg" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-32 w-full rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  if (query.isError || !data) {
    return (
      <ErrorState
        title="Unable to load administrator dashboard"
        description={
          query.error instanceof Error
            ? query.error.message
            : "Institutional dashboard statistics could not be retrieved right now."
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  const { population, profileCompleteness, researchOverview, workflowWorkload } = data;
  const thresholdShare =
    population.totalAcademicStaff > 0
      ? Math.round((profileCompleteness.meetingThresholdCount / population.totalAcademicStaff) * 100)
      : 0;

  const trendData = researchOverview.recentAnnualTrend.points.map((point) => ({
    year: String(point.year),
    count: point.count
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Institutional overview"
        description="University-wide summary of academic staff profiles, organizational structure, operational review queues, and verified research output."
        primaryAction={
          <Button asChild size="sm">
            <Link href={routes.admin.analytics}>
              <BarChart3 aria-hidden="true" className="size-4" />
              Institutional analytics
            </Link>
          </Button>
        }
        secondaryAction={
          <Button asChild variant="outline" size="sm">
            <Link href={routes.admin.staff}>Manage academic staff</Link>
          </Button>
        }
      />

      {/* 1. Primary Academic Staff Population KPIs */}
      <section aria-labelledby="admin-staff-population-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="admin-staff-population-heading" className="text-heading-4">
            Academic staff population
          </h2>
          <p className="text-body-sm text-muted-foreground">
            Includes all academic staff records (excludes non-academic administrator accounts).
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total academic staff"
            value={population.totalAcademicStaff}
            description={`${population.activeAcademicStaff} active · ${population.invitedAcademicStaff} invited · ${population.inactiveAcademicStaff} inactive`}
            icon={<Users className="size-5" />}
          />
          <StatCard
            label="Publicly discoverable staff"
            value={population.publiclyDiscoverableStaff}
            description="Active academic staff with public directory visibility enabled"
            icon={<Globe className="size-5" />}
          />
          <StatCard
            label="Active academic structure"
            value={`${population.activeFaculties} / ${population.activeDepartments}`}
            description={`${population.activeFaculties} active faculties · ${population.activeDepartments} active departments`}
            icon={<Building2 className="size-5" />}
          />
          <StatCard
            label="Unique verified publications"
            value={researchOverview.uniqueVerifiedPublications}
            description={`${researchOverview.staffWithVerifiedPublications} staff with verified works · ${researchOverview.staffWithZeroVerifiedPublications} without verified works`}
            icon={<BookOpen className="size-5" />}
          />
        </div>
      </section>

      {/* 2. Profile Completeness & Account Status Distribution */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-heading-4">
              <Layers aria-hidden="true" className="size-4 text-primary" />
              <span>Academic profile completeness</span>
            </CardTitle>
            <CardDescription>
              Measures recorded profile sections ({profileCompleteness.thresholdPercent}%
              presentational threshold), not academic performance or promotion readiness.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-body-sm">
                <span className="text-muted-foreground">
                  {profileCompleteness.meetingThresholdCount} of{" "}
                  {profileCompleteness.eligibleStaffCount} staff profiles at{" "}
                  {profileCompleteness.thresholdPercent}% or above
                </span>
                <span className="font-medium tabular-nums">{thresholdShare}%</span>
              </div>
              <Progress
                value={thresholdShare}
                max={100}
                aria-label={`Profiles meeting ${profileCompleteness.thresholdPercent} percent completeness`}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {profileCompleteness.buckets.map((bucket) => (
                <div
                  key={bucket.key}
                  className="rounded-lg border border-border bg-muted/40 p-3 text-center"
                >
                  <p className="text-caption text-muted-foreground">{bucket.label}</p>
                  <p className="mt-1 text-heading-3 tabular-nums">{bucket.count}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-heading-4">
              <FlaskConical aria-hidden="true" className="size-4 text-primary" />
              <span>Verified research &amp; classification overview</span>
            </CardTitle>
            <CardDescription>
              Authoritative verified outputs vs. unverified submission states ({workflowWorkload.draftPublicationSubmissions} draft,{" "}
              {workflowWorkload.pendingPublicationSubmissions} pending,{" "}
              {workflowWorkload.rejectedPublicationSubmissions} rejected).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <p className="text-caption text-muted-foreground">Verified publications</p>
                <p className="mt-1 text-heading-3 tabular-nums">
                  {researchOverview.uniqueVerifiedPublications}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <p className="text-caption text-muted-foreground">Confirmed classified</p>
                <p className="mt-1 text-heading-3 tabular-nums">
                  {researchOverview.classifiedVerifiedPublications}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <p className="text-caption text-muted-foreground">Classification coverage</p>
                <p className="mt-1 text-heading-3 tabular-nums">
                  {researchOverview.classificationCoverage.isApplicable
                    ? formatCoveragePercent(
                        researchOverview.classificationCoverage.coverageRatio
                      )
                    : "N/A"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant="neutral">
                Staff with verified works: {researchOverview.staffWithVerifiedPublications}
              </Badge>
              <Badge variant="neutral">
                Staff with 0 verified works: {researchOverview.staffWithZeroVerifiedPublications}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3. Action Items & Institutional Trend */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <AdministrativeActionItems
            workflow={workflowWorkload}
            thresholdPercent={profileCompleteness.thresholdPercent}
          />
        </div>

        <div className="min-w-0 lg:col-span-5">
          <BarChart
            title={`Verified research trend (${researchOverview.recentAnnualTrend.startYear}–${researchOverview.recentAnnualTrend.endYear})`}
            description="Unique verified publications grouped by original publication year."
            accessibleLabel="Institutional verified publications by year"
            data={trendData}
            categoryKey="year"
            categoryLabel="Publication year"
            series={[{ dataKey: "count", label: "Unique verified publications" }]}
            formatValue={(value) => String(Math.round(value))}
            emptyLabel="No verified publications in this period"
          />
        </div>
      </div>

      {/* 4. Quick Links to Core Admin Workspaces */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-heading-5">Administration workspaces</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={routes.admin.departments}>Faculties &amp; departments</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={routes.admin.publications}>Publication review queue</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={routes.admin.settings}>Taxonomy &amp; system settings</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
