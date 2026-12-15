"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Filter, Search, Sparkles, Users, X } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { useRouter } from "next/navigation";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { PageContainer } from "@/components/layout/page-container";
import { AcademicStaffCard } from "@/components/public/academic-staff-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  buildPublicStaffFilterHref,
  PUBLIC_STAFF_SEARCH_MAX_LENGTH
} from "@/config/navigation";
import { routes } from "@/config/routes";
import {
  usePublicStaffDirectory,
  usePublicStaffFilters
} from "@/features/staff/hooks/use-public-staff";
import type {
  PublicStaffDirectoryParams,
  PublicStaffDirectoryResponse,
  PublicStaffFilterOptions,
  PublicStaffSearchMode,
  PublicStaffSortOption
} from "@/features/staff/public-types";
import { SearchAvailabilityNotice } from "./search-availability-notice";
import { SearchExampleQueries } from "./search-example-queries";
import {
  StaffDirectoryFilters,
  type StaffDirectoryFiltersValue
} from "./staff-directory-filters";
import { StaffSearchMode } from "./staff-search-mode";

export interface PublicStaffDirectoryProps {
  initialParams: PublicStaffDirectoryParams;
  initialData: PublicStaffDirectoryResponse | null;
  initialFilters: PublicStaffFilterOptions | null;
}

export function PublicStaffDirectory({
  initialParams,
  initialData,
  initialFilters
}: PublicStaffDirectoryProps) {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState(initialParams.q ?? "");
  const [selectedMode, setSelectedMode] = useState<PublicStaffSearchMode>(
    initialParams.mode ?? "standard"
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync controlled search box & mode when navigating back/forward or clicking chips
  useEffect(() => {
    setSearchInput(initialParams.q ?? "");
  }, [initialParams.q]);

  useEffect(() => {
    setSelectedMode(initialParams.mode ?? "standard");
  }, [initialParams.mode]);

  const activeParams: PublicStaffDirectoryParams = useMemo(
    () => ({
      q: initialParams.q,
      mode: initialParams.mode ?? "standard",
      facultyId: initialParams.facultyId,
      departmentId: initialParams.departmentId,
      rank: initialParams.rank,
      specialization: initialParams.specialization,
      researchArea: initialParams.researchArea,
      publicationResearchAreaId: initialParams.publicationResearchAreaId,
      sort: initialParams.sort ?? (initialParams.q ? "relevance" : "name_asc"),
      page: initialParams.page ?? 1,
      limit: initialParams.limit ?? 12
    }),
    [initialParams]
  );

  const directoryQuery = usePublicStaffDirectory(activeParams, initialData);
  const filtersQuery = usePublicStaffFilters(initialFilters);

  const filterOptions = filtersQuery.data;
  const directoryData = directoryQuery.data;
  const isUpdating = directoryQuery.isFetching && !directoryQuery.isLoading;
  const searchMeta = directoryData?.search;
  const isEffectiveIntelligent =
    searchMeta?.effectiveMode === "intelligent" && Boolean(activeParams.q);

  const activeFilterCount = [
    activeParams.facultyId,
    activeParams.departmentId,
    activeParams.rank,
    activeParams.specialization,
    activeParams.researchArea,
    activeParams.publicationResearchAreaId
  ].filter(Boolean).length;

  const hasAnyCriteria = Boolean(activeParams.q || activeFilterCount > 0);

  function navigateWith(next: Partial<PublicStaffDirectoryParams>, resetPage = true) {
    const merged: PublicStaffDirectoryParams = {
      ...activeParams,
      ...next,
      page: resetPage ? 1 : (next.page ?? activeParams.page)
    };
    const nextHasQuery = Boolean(merged.q?.trim());
    if (!nextHasQuery && merged.sort === "relevance") {
      merged.sort = "name_asc";
    } else if (
      nextHasQuery &&
      (next.q !== undefined || next.mode !== undefined) &&
      next.sort === undefined
    ) {
      merged.sort = "relevance";
    }

    const href = buildPublicStaffFilterHref({
      q: merged.q,
      mode: merged.mode,
      facultyId: merged.facultyId,
      departmentId: merged.departmentId,
      rank: merged.rank,
      specialization: merged.specialization,
      researchArea: merged.researchArea,
      publicationResearchAreaId: merged.publicationResearchAreaId,
      sort: merged.sort,
      page: merged.page
    });
    router.push(href);
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = searchInput.trim().replace(/\s+/g, " ");
    navigateWith({ q: cleaned || undefined, mode: selectedMode }, true);
  }

  function handleModeChange(nextMode: PublicStaffSearchMode) {
    setSelectedMode(nextMode);
    const cleaned = searchInput.trim().replace(/\s+/g, " ");
    if (cleaned || activeParams.q) {
      navigateWith({ q: cleaned || activeParams.q, mode: nextMode }, true);
    } else {
      navigateWith({ mode: nextMode }, true);
    }
  }

  function handleSelectExampleQuery(example: string) {
    setSearchInput(example);
    setSelectedMode("intelligent");
    navigateWith({ q: example, mode: "intelligent" }, true);
  }

  function handleClearSearch() {
    setSearchInput("");
    navigateWith({ q: undefined }, true);
  }

  function handleFiltersChange(nextFilters: StaffDirectoryFiltersValue) {
    navigateWith(
      {
        facultyId: nextFilters.facultyId,
        departmentId: nextFilters.departmentId,
        rank: nextFilters.rank,
        specialization: nextFilters.specialization,
        researchArea: nextFilters.researchArea
      },
      true
    );
  }

  function handleClearAll() {
    setSearchInput("");
    setSelectedMode("standard");
    setMobileFiltersOpen(false);
    router.push(routes.staffDirectory);
  }

  const sortOptions = useMemo<SelectOption[]>(() => {
    const list: SelectOption[] = [];
    if (activeParams.q) {
      list.push({ value: "relevance", label: "Relevance" });
    }
    list.push({ value: "name_asc", label: "Name: A to Z" });
    list.push({ value: "name_desc", label: "Name: Z to A" });
    return list;
  }, [activeParams.q]);

  const activeChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];

    if (activeParams.q) {
      chips.push({
        key: "q",
        label: `Search: "${activeParams.q}"`,
        onRemove: () => {
          setSearchInput("");
          navigateWith({ q: undefined }, true);
        }
      });
    }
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
        label: `Research interest: ${area?.name ?? "Selected research area"}`,
        onRemove: () => navigateWith({ researchArea: undefined }, true)
      });
    }
    if (activeParams.publicationResearchAreaId) {
      const area = filterOptions?.researchAreas.find(
        (a) => a.id === activeParams.publicationResearchAreaId
      );
      chips.push({
        key: "publicationResearchAreaId",
        label: `Publication research area: ${area?.name ?? "Selected research area"}`,
        onRemove: () => navigateWith({ publicationResearchAreaId: undefined }, true)
      });
    }

    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeParams, filterOptions]);

  const currentSortValue =
    activeParams.sort === "relevance" && !activeParams.q
      ? "name_asc"
      : (activeParams.sort ?? "name_asc");

  return (
    <div className="bg-background py-8 md:py-10">
      <PageContainer className="space-y-6">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={routes.home}>Home</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Academic Staff</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <header className="space-y-2">
          <h1 className="text-heading-1 font-semibold tracking-tight text-foreground">
            Academic staff directory
          </h1>
          <p className="max-w-3xl text-body-md text-muted-foreground">
            Find academic staff by name, department, rank, or area of specialization, and explore
            their qualifications, teaching focus, professional background, and verified scholarly
            contributions.
          </p>
        </header>

        {/* Primary Search Bar */}
        <div className="space-y-3">
          <form
            role="search"
            aria-label="Search academic staff directory"
            onSubmit={handleSearchSubmit}
            className="space-y-4 rounded-lg border border-border bg-surface-raised p-4 shadow-xs"
          >
            <StaffSearchMode value={selectedMode} onChange={handleModeChange} />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="directory-staff-search" className="text-caption font-medium">
                  {selectedMode === "intelligent"
                    ? "Describe academic expertise, teaching, or research topic"
                    : "Search academic staff"}
                </Label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="directory-staff-search"
                    type="search"
                    value={searchInput}
                    maxLength={PUBLIC_STAFF_SEARCH_MAX_LENGTH}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={
                      selectedMode === "intelligent"
                        ? "e.g. who teaches power systems and renewable energy microgrids..."
                        : "Search by name, department or expertise..."
                    }
                    className="h-10 pr-9 pl-9"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      aria-label="Clear search query"
                      className="absolute top-1/2 right-1 -translate-y-1/2 grid size-8 place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X aria-hidden="true" className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button type="submit" className="h-10 px-5">
                  {selectedMode === "intelligent" ? (
                    <>
                      <Sparkles aria-hidden="true" className="size-4" />
                      Find staff
                    </>
                  ) : (
                    "Search"
                  )}
                </Button>

                {/* Mobile Filter Trigger */}
                <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                  <SheetTrigger asChild>
                    <Button type="button" variant="outline" className="h-10 lg:hidden">
                      <Filter aria-hidden="true" className="size-4" />
                      Filters
                      {activeFilterCount > 0 && (
                        <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-caption">
                          {activeFilterCount}
                        </Badge>
                      )}
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-sm">
                    <SheetHeader>
                      <SheetTitle>Filter academic staff</SheetTitle>
                      <SheetDescription>
                        Narrow results by faculty, department, academic rank, specialization, or
                        declared research interest.
                      </SheetDescription>
                    </SheetHeader>
                    <div className="mt-6">
                      <StaffDirectoryFilters
                        filters={activeParams}
                        options={filterOptions}
                        isLoadingOptions={filtersQuery.isLoading}
                        onChange={(next) => {
                          handleFiltersChange(next);
                          setMobileFiltersOpen(false);
                        }}
                        onClearAll={handleClearAll}
                        hasActiveFilters={activeFilterCount > 0}
                      />
                    </div>
                  </SheetContent>
                </Sheet>
              </div>
            </div>
          </form>

          {(selectedMode === "intelligent" || !activeParams.q) && (
            <SearchExampleQueries onSelect={handleSelectExampleQuery} />
          )}
        </div>

        {/* Active Filter Chips */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" aria-label="Active search filters">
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
          {/* Desktop Filter Sidebar */}
          <aside aria-label="Directory filters" className="hidden lg:block">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center justify-between text-heading-5">
                  <span>Filters</span>
                  {activeFilterCount > 0 && (
                    <Badge variant="secondary" className="font-normal">
                      {activeFilterCount} active
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <StaffDirectoryFilters
                  filters={activeParams}
                  options={filterOptions}
                  isLoadingOptions={filtersQuery.isLoading}
                  onChange={handleFiltersChange}
                  onClearAll={handleClearAll}
                  hasActiveFilters={activeFilterCount > 0}
                />
              </CardContent>
            </Card>
          </aside>

          {/* Results Area */}
          <section aria-label="Academic staff search results" className="min-w-0 space-y-5">
            <SearchAvailabilityNotice search={searchMeta} />

            {/* Summary & Sort Bar */}
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2" aria-live="polite">
                <p className="text-body-sm font-medium text-foreground">
                  {directoryQuery.isLoading || isUpdating ? (
                    <span className="text-muted-foreground">
                      {activeParams.mode === "intelligent" && activeParams.q
                        ? "Finding relevant academic staff…"
                        : "Searching academic staff…"}
                    </span>
                  ) : directoryData ? (
                    isEffectiveIntelligent && searchMeta?.countType === "retrieved_candidates" ? (
                      <>
                        <span className="tabular-nums font-semibold">
                          {directoryData.meta.total}
                        </span>{" "}
                        relevant academic{" "}
                        {directoryData.meta.total === 1 ? "staff member" : "staff"} found
                        {searchMeta.candidatePoolTruncated && (
                          <span className="text-caption font-normal text-muted-foreground">
                            {" "}
                            (top candidate pool shown)
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <span className="tabular-nums font-semibold">
                          {directoryData.meta.total}
                        </span>{" "}
                        academic {directoryData.meta.total === 1 ? "staff member" : "staff"} found
                      </>
                    )
                  ) : (
                    <span className="text-muted-foreground">Directory status unavailable</span>
                  )}
                </p>

                {!directoryQuery.isLoading && !isUpdating && isEffectiveIntelligent && (
                  <Badge variant="secondary" className="gap-1 font-normal">
                    <Sparkles aria-hidden="true" className="size-3 text-primary" />
                    Intelligent search
                  </Badge>
                )}
              </div>

              <div className="w-full sm:w-52">
                <SelectField
                  label="Sort by"
                  value={currentSortValue}
                  onValueChange={(value) =>
                    navigateWith({ sort: value as PublicStaffSortOption }, true)
                  }
                  options={sortOptions}
                />
              </div>
            </div>

            {directoryQuery.isLoading || isUpdating ? (
              <div
                role="status"
                className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
                aria-label="Loading academic staff cards"
              >
                {Array.from({ length: 6 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-64 w-full rounded-lg" />
                ))}
              </div>
            ) : directoryQuery.isError || !directoryData ? (
              <Card>
                <CardContent className="p-0">
                  <ErrorState
                    title="Unable to load academic staff directory"
                    description="We could not retrieve public academic staff records right now. Please try again."
                    onRetry={() => void directoryQuery.refetch()}
                  />
                </CardContent>
              </Card>
            ) : directoryData.totalPublicStaff === 0 ? (
              <Card>
                <CardContent className="p-0">
                  <EmptyState
                    icon={<Users aria-hidden="true" className="size-5" />}
                    title="No public academic staff profiles yet"
                    description="Academic staff profiles will appear here when they become publicly available."
                  />
                </CardContent>
              </Card>
            ) : directoryData.items.length === 0 ? (
              <Card>
                <CardContent className="p-0">
                  <EmptyState
                    icon={<Users aria-hidden="true" className="size-5" />}
                    title={
                      isEffectiveIntelligent
                        ? "No relevant academic staff found"
                        : "No matching academic staff"
                    }
                    description={
                      isEffectiveIntelligent
                        ? "Try rephrasing your expertise query, relaxing active filters, or switching to standard search."
                        : "Try a different name, area of specialization, or combination of filters."
                    }
                    primaryAction={
                      isEffectiveIntelligent ? (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleModeChange("standard")}
                        >
                          Try standard search
                        </Button>
                      ) : hasAnyCriteria ? (
                        <Button type="button" size="sm" onClick={handleClearAll}>
                          Browse all academic staff
                        </Button>
                      ) : undefined
                    }
                    secondaryAction={
                      isEffectiveIntelligent && hasAnyCriteria ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleClearAll}
                        >
                          Browse all academic staff
                        </Button>
                      ) : undefined
                    }
                  />
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {directoryData.items.map((staff) => (
                    <AcademicStaffCard key={staff.id} staff={staff} />
                  ))}
                </div>

                {directoryData.meta.totalPages > 1 && (
                  <div className="flex flex-col items-center justify-between gap-3 border-t border-border pt-4 sm:flex-row">
                    <p className="text-caption text-muted-foreground">
                      Page {directoryData.meta.page} of {directoryData.meta.totalPages} (
                      {directoryData.meta.total} total)
                    </p>
                    <Pagination
                      page={directoryData.meta.page}
                      totalPages={directoryData.meta.totalPages}
                      onPageChange={(nextPage) => navigateWith({ page: nextPage }, false)}
                      label="Academic staff directory pagination"
                    />
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </PageContainer>
    </div>
  );
}
