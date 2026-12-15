"use client";

import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  Clock,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  PlusCircle,
  Users
} from "lucide-react";
import Link from "next/link";
import { BarChart } from "@/components/charts/bar-chart";
import { StatCard } from "@/components/charts/stat-card";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { useStaffDashboardSummary } from "@/features/analytics/hooks/use-analytics";
import { formatCoveragePercent } from "@/features/analytics/utils";
import { DashboardCollaboratorPreview } from "@/features/collaborators/components/dashboard-collaborator-preview";
import { ProfileCompletenessCard } from "./profile-completeness-card";
import { RecentPublicationActivity } from "./recent-publication-activity";

export function StaffDashboard() {
  const query = useStaffDashboardSummary();
  const data = query.data;

  if (query.isLoading) {
    return (
      <div role="status" className="space-y-6" aria-label="Loading academic staff dashboard">
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-44 w-full rounded-lg" />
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
        title="Unable to load academic staff dashboard"
        description={
          query.error instanceof Error
            ? query.error.message
            : "Your dashboard summary could not be retrieved right now."
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  const { identity, profileCompleteness, academicHighlights, researchSummary, submissionWorkflow } =
    data;

  const yearTrendData = data.annualTrend.points.map((point) => ({
    year: String(point.year),
    count: point.count
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${identity.displayName}`}
        description="Manage your academic profile, inspect verified research contributions, and discover university collaborators."
        primaryAction={
          <Button asChild size="sm">
            <Link href={routes.dashboard.profile}>Update academic profile</Link>
          </Button>
        }
        secondaryAction={
          <Button asChild variant="outline" size="sm">
            <Link href={routes.dashboard.analytics}>
              <BarChart3 aria-hidden="true" className="size-4" />
              Research analytics
            </Link>
          </Button>
        }
      />

      {/* 1. Academic Identity & Affiliation Card */}
      <Card>
        <CardContent className="flex flex-col gap-4 pt-card-padding lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">{identity.academicRank}</Badge>
              <Badge variant="neutral" className="tabular-nums">
                {identity.staffCode}
              </Badge>
              <Badge variant={identity.isEligibleForPublicDirectory ? "success" : "neutral"}>
                {identity.isEligibleForPublicDirectory
                  ? "Public directory profile active"
                  : "Private profile (not listed publicly)"}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-md text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Building2 aria-hidden="true" className="size-4 text-primary" />
                <strong className="font-medium text-foreground">{identity.department.name}</strong>
              </span>
              <span>{identity.faculty.name}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {identity.publicProfileId && (
              <Button asChild size="sm" variant="outline">
                <Link href={`/staff/${identity.publicProfileId}`}>
                  View public profile
                  <ExternalLink aria-hidden="true" className="size-3.5" />
                </Link>
              </Button>
            )}
            <Button asChild size="sm" variant="outline">
              <Link href={routes.dashboard.addPublication}>
                <PlusCircle aria-hidden="true" className="size-3.5" />
                Add publication
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 2. Authoritative Profile Completeness */}
      <ProfileCompletenessCard profileCompleteness={profileCompleteness} />

      {/* 3. Academic Highlights & Declared Interests (Staff-first foundation) */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-heading-5">
              <GraduationCap aria-hidden="true" className="size-4 text-primary" />
              <span>Academic background &amp; declared expertise</span>
            </CardTitle>
            <CardDescription>
              Recorded qualifications ({academicHighlights.qualificationCount}), courses taught (
              {academicHighlights.courseCount}), experience entries (
              {academicHighlights.experienceCount}), and achievements (
              {academicHighlights.achievementCount}).
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={routes.dashboard.profile}>
              Edit academic sections
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-body-sm font-medium text-foreground">
              Areas of specialization ({academicHighlights.specializationCount})
            </p>
            {academicHighlights.specializations.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {academicHighlights.specializations.slice(0, 8).map((spec) => (
                  <Badge key={spec} variant="neutral">
                    {spec}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-body-sm text-muted-foreground">
                No specializations recorded yet. Add specializations in your profile to strengthen
                staff discovery.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-body-sm font-medium text-foreground">
              Declared research interests ({academicHighlights.declaredResearchInterestCount})
            </p>
            {academicHighlights.declaredResearchInterests.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {academicHighlights.declaredResearchInterests.map((interest) => (
                  <Badge key={interest.areaId} variant="info">
                    {interest.name}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-body-sm text-muted-foreground">
                No taxonomy research interests declared yet. Self-reported interests remain distinct
                from publication classifications.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 4. Publication & Research Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Verified authored publications"
          value={researchSummary.verifiedAuthoredPublications}
          description="Distinct verified publications listing you as an internal author (includes co-authored works submitted by colleagues)"
          icon={<BookOpen className="size-5" />}
        />
        <StatCard
          label="My pending submissions"
          value={submissionWorkflow.pendingCount}
          description={`Submitted by you (${submissionWorkflow.rejectedCount} requiring revision, ${submissionWorkflow.draftCount} draft)`}
          icon={<Clock className="size-5" />}
        />
        <StatCard
          label="Recorded internal co-authors"
          value={researchSummary.distinctInternalCoAuthors}
          description="Distinct colleagues across verified publications (separate from recommended candidates)"
          icon={<Users className="size-5" />}
        />
        <StatCard
          label="Classification coverage"
          value={
            researchSummary.classificationCoverage.isApplicable
              ? formatCoveragePercent(researchSummary.classificationCoverage.coverageRatio)
              : "N/A"
          }
          description={
            researchSummary.classificationCoverage.isApplicable
              ? `${researchSummary.classificationCoverage.classifiedPublications} of ${researchSummary.classificationCoverage.totalVerifiedPublications} verified works have confirmed areas`
              : "Applies once you have verified authored publications"
          }
          icon={<FlaskConical className="size-5" />}
        />
      </div>

      {submissionWorkflow.rejectedCount > 0 && (
        <Alert variant="warning">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <AlertTitle>Submissions requiring attention</AlertTitle>
            <AlertDescription>
              You have {submissionWorkflow.rejectedCount} rejected publication{" "}
              {submissionWorkflow.rejectedCount === 1 ? "submission" : "submissions"}. Review the
              feedback and update the record in{" "}
              <Link href={routes.dashboard.publications} className="font-medium underline">
                My publications
              </Link>
              .
            </AlertDescription>
          </div>
        </Alert>
      )}

      {/* 5. Personal Research Trend & Recent Submissions */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          {researchSummary.verifiedAuthoredPublications > 0 ? (
            <BarChart
              title={`Verified publication trend (${data.annualTrend.startYear}–${data.annualTrend.endYear})`}
              description="Distinct verified authored publications grouped by publication year."
              accessibleLabel="Personal verified publications by year"
              data={yearTrendData}
              categoryKey="year"
              categoryLabel="Publication year"
              series={[{ dataKey: "count", label: "Verified publications" }]}
              formatValue={(value) => String(Math.round(value))}
              emptyLabel="No verified publications in this period"
            />
          ) : (
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="text-heading-5">Personal verified publication trend</CardTitle>
                <CardDescription>
                  Verified authored works grouped by original publication year.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-body-sm text-muted-foreground">
                <p>
                  No verified authored publications are recorded yet ({data.annualTrend.startYear}–
                  {data.annualTrend.endYear}). Your academic staff profile, specializations, and
                  collaborator discovery remain fully active without publication records.
                </p>
                <Button asChild size="sm" variant="outline">
                  <Link href={routes.dashboard.addPublication}>Submit a publication</Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="min-w-0 lg:col-span-7">
          <RecentPublicationActivity
            submissions={data.recentSubmissions}
            workflow={submissionWorkflow}
          />
        </div>
      </div>

      {/* 6. Phase 16 Collaborator Recommendations Preview (max 3) */}
      <DashboardCollaboratorPreview />

      {/* 7. Quick Actions */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-heading-5">
            Quick actions
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={routes.dashboard.analytics}>View detailed research analytics</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={routes.dashboard.collaborators}>Discover potential collaborators</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={routes.staffDirectory}>Browse public staff directory</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
