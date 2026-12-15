"use client";

import { useMemo, useState } from "react";
import { Filter, RefreshCw, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Pagination } from "@/components/ui/pagination";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { buildCollaboratorFilterHref } from "@/config/navigation";
import { routes } from "@/config/routes";
import {
  useCollaboratorFilters,
  useCollaboratorRecommendations
} from "@/features/collaborators/hooks/use-collaborators";
import type {
  CollaboratorCategory,
  CollaboratorRecommendationsParams
} from "@/features/collaborators/types";
import { CollaboratorAvailabilityNotice } from "./collaborator-availability-notice";
import { CollaboratorEmptyState } from "./collaborator-empty-state";
import {
  CollaboratorFilters,
  type CollaboratorFiltersValue
} from "./collaborator-filters";
import { CollaboratorRecommendationCard } from "./collaborator-recommendation-card";
import { RecommendationCategoryTabs } from "./recommendation-category-tabs";
import { RecommendationContext } from "./recommendation-context";

export interface CollaboratorRecommendationsProps {
  initialParams: CollaboratorRecommendationsParams;
}

export function CollaboratorRecommendations({
  initialParams
}: CollaboratorRecommendationsProps) {
  const router = useRouter();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeParams: CollaboratorRecommendationsParams = useMemo(
    () => ({
      category: initialParams.category ?? "all",
      facultyId: initialParams.facultyId,
      departmentId: initialParams.departmentId,
      rank: initialParams.rank,
      specialization: initialParams.specialization,
      researchArea: initialParams.researchArea,
      publicationResearchAreaId: initialParams.publicationResearchAreaId,
      page: initialParams.page ?? 1,
      limit: initialParams.limit ?? 12
    }),
    [initialParams]
  );

  const recommendationsQuery = useCollaboratorRecommendations(activeParams);
  const filtersQuery = useCollaboratorFilters();

  const data = recommendationsQuery.data;
  const filterOptions = filtersQuery.data;
  const isUpdating = recommendationsQuery.isFetching && !recommendationsQuery.isLoading;

  const activeStructuredFilterCount = [
    activeParams.facultyId,
    activeParams.departmentId,
    activeParams.rank,
    activeParams.specialization,
    activeParams.researchArea,
    activeParams.publicationResearchAreaId
  ].filter(Boolean).length;

  const hasAnyFilterOrCategory =
    activeStructuredFilterCount > 0 || (activeParams.category ?? "all") !== "all";

  function navigateWith(next: Partial<CollaboratorRecommendationsParams>, resetPage = true) {
    const merged: CollaboratorRecommendationsParams = {
      ...activeParams,
      ...next,
      page: resetPage ? 1 : (next.page ?? activeParams.page)
    };
    const href = buildCollaboratorFilterHref({
      category: merged.category,
      facultyId: merged.facultyId,
      departmentId: merged.departmentId,
      rank: merged.rank,
      specialization: merged.specialization,
      researchArea: merged.researchArea,
      publicationResearchAreaId: merged.publicationResearchAreaId,
      page: merged.page
    });
    router.push(href);
  }

  function handleCategoryChange(category: CollaboratorCategory) {
    navigateWith({ category }, true);
  }

  function handleFiltersChange(nextFilters: CollaboratorFiltersValue) {
    navigateWith(
      {
        facultyId: nextFilters.facultyId,
        departmentId: nextFilters.departmentId,
        rank: nextFilters.rank,
        specialization: nextFilters.specialization,
        researchArea: nextFilters.researchArea,
        publicationResearchAreaId: nextFilters.publicationResearchAreaId
      },
      true
    );
  }

  function handleClearAll() {
    setMobileFiltersOpen(false);
    router.push(routes.dashboard.collaborators);
  }

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];

    if (activeParams.facultyId) {
      const faculty = filterOptions?.faculties.find((f) => f.id === activeParams.facultyId);
      chips.push({
        key: "facultyId",
        label: `Faculty: ${faculty?.name ?? "Selected faculty"}`,
        onRemove: () => navigateWith({ facultyId: undefined, departmentId: undefined }, true)
      });
    }
    if (activeParams.departmentId) {
      const dept = filterOptions?.faculties
        .flatMap((f) => f.departments)
        .find((d) => d.id === activeParams.departmentId);
      chips.push({
        key: "departmentId",
        label: `Department: ${dept?.name ?? "Selected department"}`,
        onRemove: () => navigateWith({ departmentId: undefined }, true)
      });
    }
    if (activeParams.rank) {
      chips.push({
        key: "rank",
        label: `Rank: ${activeParams.rank}`,
        onRemove: () => navigateWith({ rank: undefined }, true)
      });
    }
    if (activeParams.specialization) {
      chips.push({
        key: "specialization",
        label: `Specialization: ${activeParams.specialization}`,
        onRemove: () => navigateWith({ specialization: undefined }, true)
      });
    }
    if (activeParams.researchArea) {
      const area = filterOptions?.researchAreas.find((a) => a.id === activeParams.researchArea);
      chips.push({
        key: "researchArea",
        label: `Research interest: ${area?.name ?? "Selected area"}`,
        onRemove: () => navigateWith({ researchArea: undefined }, true)
      });
    }
    if (activeParams.publicationResearchAreaId) {
      const area = filterOptions?.researchAreas.find(
        (a) => a.id === activeParams.publicationResearchAreaId
      );
      chips.push({
        key: "publicationResearchAreaId",
        label: `Confirmed area: ${area?.name ?? "Selected area"}`,
        onRemove: () => navigateWith({ publicationResearchAreaId: undefined }, true)
      });
    }

    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeParams, filterOptions]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discover research collaborators"
        description="Find academic colleagues with related expertise, shared research interests, and potential interdisciplinary research connections."
        primaryAction={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={recommendationsQuery.isFetching}
            onClick={() => void recommendationsQuery.refetch()}
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-4 ${recommendationsQuery.isFetching ? "animate-spin" : ""}`}
            />
            Refresh recommendations
          </Button>
        }
        secondaryAction={
          <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
            <SheetTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="lg:hidden">
                <Filter aria-hidden="true" className="size-4" />
                Filters
                {activeStructuredFilterCount > 0 && (
                  <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-caption">
                    {activeStructuredFilterCount}
                  </Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-sm">
              <SheetHeader>
                <SheetTitle>Filter collaborator recommendations</SheetTitle>
                <SheetDescription>
                  Narrow recommendations by faculty, department, rank, specialization, declared
                  research interest, or confirmed publication area.
                </SheetDescription>
              </SheetHeader>
              <div className="mt-6">
                <CollaboratorFilters
                  filters={activeParams}
                  options={filterOptions}
                  isLoadingOptions={filtersQuery.isLoading}
                  onChange={(next) => {
                    handleFiltersChange(next);
                    setMobileFiltersOpen(false);
                  }}
                  onClearAll={handleClearAll}
                  hasActiveFilters={activeStructuredFilterCount > 0}
                />
              </div>
            </SheetContent>
          </Sheet>
        }
      />

      {data?.subjectContext && <RecommendationContext context={data.subjectContext} />}

      <RecommendationCategoryTabs
        value={activeParams.category ?? "all"}
        onChange={handleCategoryChange}
      />

      {activeChips.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2"
          aria-label="Active collaborator filters"
        >
          {activeChips.map((chip) => (
            <Badge key={chip.key} variant="secondary" className="gap-1.5 py-1 pr-1.5 font-normal">
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.onRemove}
                aria-label={`Remove ${chip.label}`}
                className="rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X aria-hidden="true" className="size-3" />
              </button>
            </Badge>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto px-2 py-1 text-caption"
            onClick={handleClearAll}
          >
            Clear all
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[270px_1fr] lg:items-start">
        <aside aria-label="Recommendation filters" className="hidden lg:block">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-heading-5">
                <span>Filters</span>
                {activeStructuredFilterCount > 0 && (
                  <Badge variant="secondary" className="font-normal">
                    {activeStructuredFilterCount} active
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <CollaboratorFilters
                filters={activeParams}
                options={filterOptions}
                isLoadingOptions={filtersQuery.isLoading}
                onChange={handleFiltersChange}
                onClearAll={handleClearAll}
                hasActiveFilters={activeStructuredFilterCount > 0}
              />
            </CardContent>
          </Card>
        </aside>

        <section aria-label="Collaborator recommendations" className="min-w-0 space-y-5">
          {data && (
            <CollaboratorAvailabilityNotice
              recommendation={data.recommendation}
              subjectContext={data.subjectContext}
            />
          )}

          {/* Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-4 py-3">
            <p className="text-body-sm font-medium text-foreground" aria-live="polite">
              {recommendationsQuery.isLoading || isUpdating ? (
                <span className="text-muted-foreground">
                  Finding relevant academic collaborators…
                </span>
              ) : data ? (
                <>
                  <span className="tabular-nums font-semibold">{data.meta.total}</span> relevant{" "}
                  {data.meta.total === 1 ? "colleague" : "colleagues"} recommended
                  {data.recommendation.candidatePoolTruncated && (
                    <span className="text-caption font-normal text-muted-foreground">
                      {" "}
                      (top candidate pool shown)
                    </span>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">Recommendation status unavailable</span>
              )}
            </p>

            {data && data.recommendation.effectiveMethod === "hybrid" && (
              <Badge variant="secondary" className="gap-1 font-normal">
                <Sparkles aria-hidden="true" className="size-3 text-primary" />
                Hybrid profile &amp; research matching
              </Badge>
            )}
          </div>

          {recommendationsQuery.isLoading || isUpdating ? (
            <div
              role="status"
              className="grid gap-4 md:grid-cols-2"
              aria-label="Loading collaborator recommendations"
            >
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-72 w-full rounded-lg" />
              ))}
            </div>
          ) : recommendationsQuery.isError || !data ? (
            <Card>
              <CardContent className="p-0">
                <ErrorState
                  title="Unable to load collaborator recommendations"
                  description="We could not retrieve personalized recommendations right now. Please try again."
                  onRetry={() => void recommendationsQuery.refetch()}
                />
              </CardContent>
            </Card>
          ) : data.items.length === 0 ? (
            <CollaboratorEmptyState
              availability={data.recommendation.availability}
              hasActiveFilters={hasAnyFilterOrCategory}
              onClearFilters={handleClearAll}
            />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                {data.items.map((candidate) => (
                  <CollaboratorRecommendationCard key={candidate.id} candidate={candidate} />
                ))}
              </div>

              {data.meta.totalPages > 1 && (
                <div className="flex flex-col items-center justify-between gap-3 border-t border-border pt-4 sm:flex-row">
                  <p className="text-caption text-muted-foreground">
                    Page {data.meta.page} of {data.meta.totalPages} ({data.meta.total} retrieved)
                  </p>
                  <Pagination
                    page={data.meta.page}
                    totalPages={data.meta.totalPages}
                    onPageChange={(nextPage) => navigateWith({ page: nextPage }, false)}
                    label="Collaborator recommendations pagination"
                  />
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
