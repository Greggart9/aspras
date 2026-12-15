"use client";

import { AlertTriangle, CheckCircle2, Cpu, Database, FlaskConical, Layers } from "lucide-react";
import Link from "next/link";
import { StatCard } from "@/components/charts/stat-card";
import { ErrorState } from "@/components/shared/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/routes";
import { useAdminIntelligenceCoverage } from "@/features/analytics/hooks/use-analytics";
import { formatCoveragePercent } from "@/features/analytics/utils";

export function InstitutionalIntelligenceTab() {
  const query = useAdminIntelligenceCoverage();
  const data = query.data;

  if (query.isLoading) {
    return (
      <div role="status" className="space-y-6" aria-label="Loading intelligence coverage analytics">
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
        title="Unable to load intelligence coverage"
        description={
          query.error instanceof Error
            ? query.error.message
            : "Intelligence coverage diagnostics could not be loaded."
        }
        onRetry={() => void query.refetch()}
      />
    );
  }

  const { compatibleTarget, embeddings, jobs, classification } = data;

  const coverageBars = [
    {
      key: "academic-profile",
      label: "Eligible public staff — Academic Profile embeddings",
      numerator: embeddings.staffWithAcademicProfileEmbedding,
      denominator: embeddings.eligiblePublicStaffCount,
      ratio: embeddings.academicProfileCoverageRatio,
      note: "Private, invited, and inactive staff are excluded from the public-search eligibility denominator."
    },
    {
      key: "research-expertise",
      label: "Eligible public staff — Research Expertise embeddings",
      numerator: embeddings.staffWithResearchExpertiseEmbedding,
      denominator: embeddings.eligiblePublicStaffCount,
      ratio: embeddings.researchExpertiseCoverageRatio,
      note: "Combines verified publications and declared research interests where present."
    },
    {
      key: "verified-publications",
      label: "Verified publications — Publication embeddings",
      numerator: embeddings.publicationsWithCurrentEmbedding,
      denominator: embeddings.eligibleVerifiedPublicationsCount,
      ratio: embeddings.publicationEmbeddingCoverageRatio,
      note: "Only VERIFIED publications are eligible; drafts, pending, and rejected submissions are excluded."
    },
    {
      key: "taxonomy-areas",
      label: "Active research taxonomy — Category embeddings",
      numerator: embeddings.researchAreasWithCurrentEmbedding,
      denominator: embeddings.activeResearchAreasCount,
      ratio: embeddings.researchAreaCoverageRatio,
      note: "Required for semantic research classification."
    },
    {
      key: "confirmed-classification",
      label: "Verified publications — Confirmed classification coverage",
      numerator: classification.publicationsWithConfirmedAreas,
      denominator: classification.verifiedPublicationsCount,
      ratio: classification.confirmedClassificationCoverageRatio,
      note: "Measures confirmed classification completion rather than ML classification accuracy."
    }
  ];

  return (
    <div className="space-y-6">
      <Alert variant="info">
        <Database aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <div>
          <AlertTitle>Compatible stored representation target</AlertTitle>
          <AlertDescription>
            Model <code className="font-mono">{compatibleTarget.model}</code> · Revision{" "}
            <code className="font-mono">
              {compatibleTarget.modelRevision ?? "Pending first model run"}
            </code>{" "}
            · Representation <code className="font-mono">{compatibleTarget.representationVersion}</code>{" "}
            ({compatibleTarget.dimensions}-d). Stale, failed, pending, private-ineligible, or
            model-mismatched rows are excluded from current compatible coverage counts.
          </AlertDescription>
        </div>
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Academic profile vector coverage"
          value={formatCoveragePercent(embeddings.academicProfileCoverageRatio)}
          description={`${embeddings.staffWithAcademicProfileEmbedding} of ${embeddings.eligiblePublicStaffCount} eligible public staff`}
          icon={<Cpu className="size-5" />}
        />
        <StatCard
          label="Verified publication vector coverage"
          value={formatCoveragePercent(embeddings.publicationEmbeddingCoverageRatio)}
          description={`${embeddings.publicationsWithCurrentEmbedding} of ${embeddings.eligibleVerifiedPublicationsCount} verified publications`}
          icon={<Layers className="size-5" />}
        />
        <StatCard
          label="Confirmed classification coverage"
          value={formatCoveragePercent(classification.confirmedClassificationCoverageRatio)}
          description={`${classification.publicationsWithConfirmedAreas} of ${classification.verifiedPublicationsCount} verified publications (not model accuracy)`}
          icon={<FlaskConical className="size-5" />}
        />
        <StatCard
          label="Runs awaiting human review"
          value={classification.runsAwaitingReview}
          description={`${jobs.pending + jobs.processing} active jobs · ${jobs.failed} failed background jobs`}
          icon={jobs.failed > 0 ? <AlertTriangle className="size-5" /> : <CheckCircle2 className="size-5" />}
        />
      </div>

      {/* Coverage Progress Details */}
      <Card>
        <CardHeader>
          <CardTitle className="text-heading-4">Representation &amp; classification readiness</CardTitle>
          <CardDescription>
            Distinguishes compatible current embeddings, queued/stale states, and human-confirmed
            classifications directly from PostgreSQL stored state.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {coverageBars.map((item) => {
            const pct = item.ratio !== null ? Math.round(item.ratio * 100) : 0;
            return (
              <div key={item.key} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
                  <span className="font-medium text-foreground">{item.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {item.numerator} / {item.denominator} ({formatCoveragePercent(item.ratio)})
                  </span>
                </div>
                <Progress value={pct} max={100} aria-label={item.label} />
                <p className="text-caption text-muted-foreground">{item.note}</p>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Embedding States, Job Queue & Classification Run Breakdown */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-heading-5">Non-current embedding states</CardTitle>
            <CardDescription>
              Stored embedding rows excluded from ready compatible coverage counts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-body-sm">
            <div className="flex items-center justify-between">
              <span>Pending / Processing</span>
              <Badge variant="neutral" className="tabular-nums">
                {embeddings.pendingRepresentations}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Stale (awaiting refresh)</span>
              <Badge variant={embeddings.staleRepresentations > 0 ? "warning" : "neutral"} className="tabular-nums">
                {embeddings.staleRepresentations}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Incompatible model / revision</span>
              <Badge variant={embeddings.incompatibleRepresentations > 0 ? "warning" : "neutral"} className="tabular-nums">
                {embeddings.incompatibleRepresentations}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Failed</span>
              <Badge variant={embeddings.failedRepresentations > 0 ? "destructive" : "neutral"} className="tabular-nums">
                {embeddings.failedRepresentations}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Ineligible (private / inactive / retracted)</span>
              <Badge variant="neutral" className="tabular-nums">
                {embeddings.ineligibleRepresentations}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-heading-5">Background intelligence jobs</CardTitle>
            <CardDescription>
              Durable job queue counts persisted in PostgreSQL.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-body-sm">
            <div className="flex items-center justify-between">
              <span>Completed</span>
              <Badge variant="success" className="tabular-nums">
                {jobs.completed}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Pending</span>
              <Badge variant="neutral" className="tabular-nums">
                {jobs.pending}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Processing</span>
              <Badge variant="info" className="tabular-nums">
                {jobs.processing}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Failed</span>
              <Badge variant={jobs.failed > 0 ? "destructive" : "neutral"} className="tabular-nums">
                {jobs.failed}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Cancelled</span>
              <Badge variant="neutral" className="tabular-nums">
                {jobs.cancelled}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-heading-5">Classification run workflow</CardTitle>
            <CardDescription>
              Run statuses across verified publications (distinct from confirmed area coverage).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-body-sm">
            <div className="flex items-center justify-between">
              <span>Awaiting human review</span>
              <Badge variant={classification.runsAwaitingReview > 0 ? "info" : "neutral"} className="tabular-nums">
                {classification.runsAwaitingReview}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Confirmed runs</span>
              <Badge variant="success" className="tabular-nums">
                {classification.runsConfirmed}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>No taxonomy match</span>
              <Badge variant="neutral" className="tabular-nums">
                {classification.runsNoMatch}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Stale / Pending / Processing</span>
              <Badge variant="neutral" className="tabular-nums">
                {classification.runsStale + classification.runsPendingOrProcessing}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span>Failed runs</span>
              <Badge variant={classification.runsFailed > 0 ? "destructive" : "neutral"} className="tabular-nums">
                {classification.runsFailed}
              </Badge>
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <Button asChild size="sm" variant="outline">
                <Link href={routes.admin.publications}>Review publications</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={routes.admin.settings}>Taxonomy &amp; embeddings</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
