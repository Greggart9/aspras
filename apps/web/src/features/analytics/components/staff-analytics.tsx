"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Download,
  ExternalLink,
  FlaskConical,
  GitBranch,
  Layers,
  Users
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { BarChart } from "@/components/charts/bar-chart";
import { DonutChart, type DonutDatum } from "@/components/charts/donut-chart";
import { HorizontalBarChart } from "@/components/charts/horizontal-bar-chart";
import { StatCard } from "@/components/charts/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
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
import { routes } from "@/config/routes";
import { useAnalyticsCsvDownload, useStaffAnalytics } from "@/features/analytics/hooks/use-analytics";
import type { StaffAnalyticsExportType } from "@/features/analytics/types";
import {
  buildStaffAnalyticsExportPath,
  buildStaffAnalyticsUrl,
  formatAnalyticsYearScope,
  formatCoveragePercent,
  parseStaffAnalyticsSearchParams,
  getAnalyticsMaxYear,
  validateYearRangeInputs
} from "@/features/analytics/utils";
import { PUBLICATION_TYPE_LABELS } from "@/features/publications/constants";

const STAFF_EXPORT_OPTIONS: ReadonlyArray<{
  value: StaffAnalyticsExportType;
  label: string;
}> = [
  { value: "verified_publications", label: "Verified publications (CSV)" },
  { value: "research_areas", label: "Confirmed research areas (CSV)" },
  { value: "coauthors", label: "Recorded internal co-authors (CSV)" }
];

export function StaffAnalytics() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeFilter = parseStaffAnalyticsSearchParams(searchParams);

  const [startYearInput, setStartYearInput] = useState(
    activeFilter.startYear !== undefined ? String(activeFilter.startYear) : ""
  );
  const [endYearInput, setEndYearInput] = useState(
    activeFilter.endYear !== undefined ? String(activeFilter.endYear) : ""
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [exportType, setExportType] = useState<StaffAnalyticsExportType>("verified_publications");

  useEffect(() => {
    setStartYearInput(activeFilter.startYear !== undefined ? String(activeFilter.startYear) : "");
    setEndYearInput(activeFilter.endYear !== undefined ? String(activeFilter.endYear) : "");
  }, [activeFilter.startYear, activeFilter.endYear]);

  const query = useStaffAnalytics(activeFilter);
  const exportMutation = useAnalyticsCsvDownload();
  const data = query.data;

  function applyYearFilter(e: React.FormEvent) {
    e.preventDefault();
    const checked = validateYearRangeInputs(startYearInput, endYearInput);
    if (!checked.ok) {
      setValidationError(checked.message);
      return;
    }
    setValidationError(null);
    router.replace(
      buildStaffAnalyticsUrl({
        startYear: checked.startYear,
        endYear: checked.endYear
      }),
      { scroll: false }
    );
  }

  function clearYearFilter() {
    setValidationError(null);
    setStartYearInput("");
    setEndYearInput("");
    router.replace(buildStaffAnalyticsUrl({}), { scroll: false });
  }

  async function handleExportCsv() {
    const apiPath = buildStaffAnalyticsExportPath(exportType, activeFilter);
    try {
      const outcome = await exportMutation.mutateAsync({
        apiRelativePath: apiPath,
        fallbackFilename: `aspras-staff-${exportType}.csv`
      });
      toast.success(`Downloaded ${outcome.filename} (${outcome.rowCount} rows).`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to export report.");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Individual research analytics"
        description="Descriptive summary of your verified authored publications, confirmed research areas, recorded co-authorship, and declared research interests."
        primaryAction={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={exportType}
              onValueChange={(value) => setExportType(value as StaffAnalyticsExportType)}
            >
              <SelectTrigger aria-label="Select individual CSV report" className="w-60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STAFF_EXPORT_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleExportCsv()}
              isLoading={exportMutation.isPending}
              disabled={query.isLoading || query.isError}
            >
              <Download aria-hidden="true" className="size-4" />
              Export CSV
            </Button>
          </div>
        }
        secondaryAction={
          <Button asChild variant="outline" size="sm">
            <Link href={routes.dashboard.overview}>Back to dashboard</Link>
          </Button>
        }
      />

      {/* Publication-year filter bar */}
      <Card>
        <CardContent className="pt-card-padding">
          <form onSubmit={applyYearFilter} className="flex flex-wrap items-end gap-3">
            <div className="w-36 space-y-1.5">
              <Label htmlFor="staff-analytics-start-year">Start year</Label>
              <Input
                id="staff-analytics-start-year"
                type="number"
                inputMode="numeric"
                min={1900}
                max={getAnalyticsMaxYear()}
                placeholder="e.g. 2021"
                value={startYearInput}
                onChange={(e) => setStartYearInput(e.target.value)}
              />
            </div>

            <div className="w-36 space-y-1.5">
              <Label htmlFor="staff-analytics-end-year">End year</Label>
              <Input
                id="staff-analytics-end-year"
                type="number"
                inputMode="numeric"
                min={1900}
                max={getAnalyticsMaxYear()}
                placeholder="e.g. 2026"
                value={endYearInput}
                onChange={(e) => setEndYearInput(e.target.value)}
              />
            </div>

            <Button type="submit" size="sm">
              Apply filter
            </Button>

            {(activeFilter.startYear !== undefined || activeFilter.endYear !== undefined) && (
              <Button type="button" variant="outline" size="sm" onClick={clearYearFilter}>
                Clear years
              </Button>
            )}

            {data && (
              <p className="ml-auto text-caption text-muted-foreground">
                Verified authored works ({formatAnalyticsYearScope(data.scope)}) ·
                Research participation is attributed using current recorded staff affiliations.
              </p>
            )}
          </form>
          {validationError && (
            <p role="alert" className="mt-2 text-body-sm text-destructive">
              {validationError}
            </p>
          )}
        </CardContent>
      </Card>

      {query.isLoading ? (
        <div role="status" className="space-y-6" aria-label="Loading individual research analytics">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} className="h-32 w-full rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-72 w-full rounded-lg" />
        </div>
      ) : query.isError || !data ? (
        <ErrorState
          title="Unable to load individual research analytics"
          description={
            query.error instanceof Error
              ? query.error.message
              : "Your research analytics could not be computed right now."
          }
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          {/* Summary KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Verified authored publications"
              value={data.summary.verifiedAuthoredPublications}
              description={`Distinct verified publications (${formatAnalyticsYearScope(data.scope)})`}
              icon={<BookOpen className="size-5" />}
            />
            <StatCard
              label="Recorded internal co-authors"
              value={data.summary.distinctInternalCoAuthors}
              description={`${data.summary.multiInternalAuthorPublications} multi-author verified works`}
              icon={<Users className="size-5" />}
            />
            <StatCard
              label="Cross-department / Cross-faculty"
              value={`${data.summary.crossDepartmentPublications} / ${data.summary.crossFacultyPublications}`}
              description={`${data.summary.crossDepartmentPublications} cross-department · ${data.summary.crossFacultyPublications} cross-faculty verified works`}
              icon={<GitBranch className="size-5" />}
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
                  ? `${data.summary.classifiedPublications} of ${data.summary.verifiedAuthoredPublications} verified works have confirmed areas`
                  : "Not applicable until a verified publication is recorded"
              }
              icon={<FlaskConical className="size-5" />}
            />
          </div>

          {/* Truthful Empty State for 0 Verified Publications */}
          {data.summary.verifiedAuthoredPublications === 0 ? (
            <Alert variant="info">
              <BookOpen aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <div>
                <AlertTitle>No verified publications in this reporting period</AlertTitle>
                <AlertDescription className="space-y-2">
                  <p>
                    No verified publications list you as an author in the selected scope.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button asChild size="sm" variant="outline">
                      <Link href={routes.dashboard.publications}>View my publications</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href={routes.dashboard.collaborators}>Discover collaborators</Link>
                    </Button>
                  </div>
                </AlertDescription>
              </div>
            </Alert>
          ) : (
            <>
              {/* Annual Trend + Publication Type */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-7">
                  <BarChart
                    title={`Verified publications by year (${data.scope.startYear}–${data.scope.endYear})`}
                    description="Counts distinct verified authored publications grouped by original publication year."
                    accessibleLabel="Annual verified authored publications"
                    data={data.annualTrend.map((point) => ({
                      year: String(point.year),
                      count: point.count
                    }))}
                    categoryKey="year"
                    categoryLabel="Publication year"
                    series={[{ dataKey: "count", label: "Verified publications" }]}
                    formatValue={(value) => String(Math.round(value))}
                  />
                </div>

                <div className="min-w-0 lg:col-span-5">
                  <DonutChart
                    title="Publication types"
                    description="Mutually exclusive breakdown reconciling to your scoped verified total."
                    accessibleLabel="Verified publications by publication type"
                    data={data.publicationTypes.map(
                      (item): DonutDatum => ({
                        label: PUBLICATION_TYPE_LABELS[item.type] ?? item.type,
                        value: item.count
                      })
                    )}
                    formatValue={(value) => String(Math.round(value))}
                    emptyLabel="No publication type records"
                  />
                </div>
              </div>

              {/* Confirmed Research Areas + Coverage Progress */}
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-8">
                  <HorizontalBarChart
                    title="Confirmed research areas (verified publications)"
                    description="Counts only effective confirmed research classifications."
                    overlapNote="Categories may overlap because one publication can belong to multiple confirmed areas."
                    accessibleLabel="Confirmed research areas across verified publications"
                    data={data.confirmedResearchAreas.map((area) => ({
                      label: area.isActive ? area.name : `${area.name} (Archived)`,
                      value: area.publicationCount
                    }))}
                    categoryLabel="Research area"
                    valueLabel="Distinct verified publications"
                    emptyLabel="No confirmed research classifications recorded yet"
                  />
                </div>

                <Card className="lg:col-span-4">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-heading-5">
                      <Layers aria-hidden="true" className="size-4 text-primary" />
                      <span>Classification coverage</span>
                    </CardTitle>
                    <CardDescription>
                      Proportion of verified authored works carrying at least one confirmed research
                      area (distinct from model accuracy).
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-body-sm">
                        <span className="text-muted-foreground">
                          {data.summary.classifiedPublications} of{" "}
                          {data.summary.verifiedAuthoredPublications} verified works classified
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatCoveragePercent(
                            data.summary.classificationCoverage.coverageRatio
                          )}
                        </span>
                      </div>
                      <Progress
                        value={Math.round(
                          (data.summary.classificationCoverage.coverageRatio ?? 0) * 100
                        )}
                        max={100}
                        aria-label="Personal verified publication classification coverage"
                      />
                    </div>
                    <p className="text-body-sm text-muted-foreground">
                      Unclassified verified works:{" "}
                      <strong className="text-foreground tabular-nums">
                        {data.summary.classificationCoverage.unclassifiedPublications}
                      </strong>
                      . Pending model suggestions remain excluded until confirmed by an
                      administrator.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </>
          )}

          {/* Declared Research Interests (Explicitly Separate from Publication Output) */}
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <CardTitle className="text-heading-5">
                  Declared research interests ({data.declaredResearchInterests.length})
                </CardTitle>
                <CardDescription>
                  Self-reported research taxonomy areas on your academic profile. Kept strictly
                  separate from publication-derived classifications.
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href={routes.dashboard.profile}>Edit declared interests</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {data.declaredResearchInterests.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {data.declaredResearchInterests.map((interest) => (
                    <Badge key={interest.areaId} variant="info">
                      {interest.name}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-body-sm text-muted-foreground">
                  No declared research interests recorded yet.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Recorded Internal Co-Authors */}
          <Card>
            <CardHeader>
              <CardTitle className="text-heading-4">Recorded internal co-authors</CardTitle>
              <CardDescription>
                University academic colleagues who share at least one verified publication with you
                in the selected scope ({formatAnalyticsYearScope(data.scope)}). Public profile links
                appear for colleagues with discoverable profiles.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.coAuthors.length === 0 ? (
                <EmptyState
                  icon={<Users aria-hidden="true" className="size-5" />}
                  title="No recorded internal co-authors in this period"
                  description="Verified multi-author university publications will appear here automatically."
                  primaryAction={
                    <Button asChild size="sm" variant="outline">
                      <Link href={routes.dashboard.collaborators}>
                        Explore potential collaborators
                      </Link>
                    </Button>
                  }
                />
              ) : (
                <Table scrollLabel="Recorded internal co-authors table">
                  <TableCaption className="sr-only">
                    Recorded internal co-authors across verified publications
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Colleague</TableHead>
                      <TableHead scope="col">Rank</TableHead>
                      <TableHead scope="col">Department</TableHead>
                      <TableHead scope="col">Faculty</TableHead>
                      <TableHead scope="col">Unit scope</TableHead>
                      <TableHead scope="col" className="text-right">
                        Shared verified works
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.coAuthors.map((coAuthor) => (
                      <TableRow key={coAuthor.staffId}>
                        <TableCell className="font-medium">
                          {coAuthor.publicProfileId ? (
                            <Link
                              href={`/staff/${coAuthor.publicProfileId}`}
                              className="inline-flex items-center gap-1 text-link hover:underline"
                            >
                              <span>{coAuthor.displayName}</span>
                              <ExternalLink aria-hidden="true" className="size-3.5" />
                            </Link>
                          ) : (
                            <span>{coAuthor.displayName}</span>
                          )}
                        </TableCell>
                        <TableCell>{coAuthor.academicRank}</TableCell>
                        <TableCell>{coAuthor.departmentName}</TableCell>
                        <TableCell>{coAuthor.facultyName}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {coAuthor.isCrossFaculty ? (
                              <Badge variant="info">Cross-faculty</Badge>
                            ) : coAuthor.isCrossDepartment ? (
                              <Badge variant="neutral">Cross-department</Badge>
                            ) : (
                              <Badge variant="neutral">Same department</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {coAuthor.sharedPublications}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
