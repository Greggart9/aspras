"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { BookOpen, Filter, Search, X } from "lucide-react";
import Link from "@/components/motion/curtain-link";
import { useRouter } from "next/navigation";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { PageContainer } from "@/components/layout/page-container";
import { PublicationCard } from "@/components/public/publication-card";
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
  buildPublicPublicationFilterHref,
  PUBLIC_SEARCH_MAX_LENGTH
} from "@/config/navigation";
import { routes } from "@/config/routes";
import { PUBLICATION_TYPE_LABELS } from "@/features/publications/constants";
import {
  usePublicPublicationDirectory,
  usePublicPublicationFilters
} from "@/features/publications/hooks/use-public-publications";
import type {
  PublicPublicationDirectoryParams,
  PublicPublicationDirectoryResponse,
  PublicPublicationFilterOptions,
  PublicPublicationSortOption
} from "@/features/publications/public-types";
import {
  PublicationDirectoryFilters,
  type PublicationDirectoryFiltersValue
} from "./publication-directory-filters";

export interface PublicPublicationDirectoryProps {
  initialParams: PublicPublicationDirectoryParams;
  initialData: PublicPublicationDirectoryResponse | null;
  initialFilters: PublicPublicationFilterOptions | null;
}

export function PublicPublicationDirectory({
  initialParams,
  initialData,
  initialFilters
}: PublicPublicationDirectoryProps) {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState(initialParams.q ?? "");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    setSearchInput(initialParams.q ?? "");
  }, [initialParams.q]);

  const activeParams: PublicPublicationDirectoryParams = useMemo(
    () => ({
      q: initialParams.q,
      type: initialParams.type,
      year: initialParams.year,
      fromYear: initialParams.fromYear,
      toYear: initialParams.toYear,
      facultyId: initialParams.facultyId,
      departmentId: initialParams.departmentId,
      authorId: initialParams.authorId,
      researchArea: initialParams.researchArea,
      sort: initialParams.sort ?? (initialParams.q ? "relevance" : "year_desc"),
      page: initialParams.page ?? 1,
      limit: initialParams.limit ?? 12
    }),
    [initialParams]
  );

  const directoryQuery = usePublicPublicationDirectory(activeParams, initialData);
  const filtersQuery = usePublicPublicationFilters(initialFilters);

  const filterOptions = filtersQuery.data;
  const directoryData = directoryQuery.data;
  const isUpdating = directoryQuery.isFetching && !directoryQuery.isLoading;

  const activeFilterCount = [
    activeParams.type,
    activeParams.year !== undefined
      ? String(activeParams.year)
      : activeParams.fromYear !== undefined || activeParams.toYear !== undefined
        ? "range"
        : undefined,
    activeParams.facultyId,
    activeParams.departmentId,
    activeParams.authorId,
    activeParams.researchArea
  ].filter(Boolean).length;

  const hasAnyCriteria = Boolean(activeParams.q || activeFilterCount > 0);

  function navigateWith(next: Partial<PublicPublicationDirectoryParams>, resetPage = true) {
    const merged: PublicPublicationDirectoryParams = {
      ...activeParams,
      ...next,
      page: resetPage ? 1 : (next.page ?? activeParams.page)
    };
    const nextHasQuery = Boolean(merged.q?.trim());
    if (!nextHasQuery && merged.sort === "relevance") {
      merged.sort = "year_desc";
    } else if (nextHasQuery && next.q !== undefined && next.sort === undefined) {
      merged.sort = "relevance";
    }

    const href = buildPublicPublicationFilterHref({
      q: merged.q,
      type: merged.type,
      year: merged.year,
      fromYear: merged.fromYear,
      toYear: merged.toYear,
      facultyId: merged.facultyId,
      departmentId: merged.departmentId,
      authorId: merged.authorId,
      researchArea: merged.researchArea,
      sort: merged.sort,
      page: merged.page
    });
    router.push(href);
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = searchInput.trim().replace(/\s+/g, " ");
    navigateWith({ q: cleaned || undefined }, true);
  }

  function handleClearSearch() {
    setSearchInput("");
    navigateWith({ q: undefined }, true);
  }

  function handleFiltersChange(nextFilters: PublicationDirectoryFiltersValue) {
    navigateWith(
      {
        type: nextFilters.type,
        year: nextFilters.year,
        fromYear: nextFilters.fromYear,
        toYear: nextFilters.toYear,
        facultyId: nextFilters.facultyId,
        departmentId: nextFilters.departmentId,
        researchArea: nextFilters.researchArea
      },
      true
    );
  }

  function handleClearAll() {
    setSearchInput("");
    setMobileFiltersOpen(false);
    router.push(routes.publicPublications);
  }

  const sortOptions = useMemo<SelectOption[]>(() => {
    const list: SelectOption[] = [];
    if (activeParams.q) {
      list.push({ value: "relevance", label: "Relevance" });
    }
    list.push({ value: "year_desc", label: "Publication year: newest first" });
    list.push({ value: "year_asc", label: "Publication year: oldest first" });
    list.push({ value: "title_asc", label: "Title: A to Z" });
    list.push({ value: "verified_desc", label: "Recently verified" });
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
    if (activeParams.type) {
      chips.push({
        key: "type",
        label: `Type: ${PUBLICATION_TYPE_LABELS[activeParams.type]}`,
        onRemove: () => navigateWith({ type: undefined }, true)
      });
    }
    if (activeParams.year !== undefined) {
      chips.push({
        key: "year",
        label: `Year: ${activeParams.year}`,
        onRemove: () => navigateWith({ year: undefined }, true)
      });
    } else if (activeParams.fromYear !== undefined || activeParams.toYear !== undefined) {
      chips.push({
        key: "yearRange",
        label: `Years: ${activeParams.fromYear ?? "…"} – ${activeParams.toYear ?? "…"}`,
        onRemove: () => navigateWith({ fromYear: undefined, toYear: undefined }, true)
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
    if (activeParams.authorId) {
      chips.push({
        key: "authorId",
        label: `Author: ${directoryData?.activeAuthor?.displayName ?? "Selected academic staff"}`,
        onRemove: () => navigateWith({ authorId: undefined }, true)
      });
    }
    if (activeParams.researchArea) {
      const area = filterOptions?.researchAreas.find((a) => a.id === activeParams.researchArea);
      chips.push({
        key: "researchArea",
        label: `Research area: ${area?.name ?? "Selected area"}`,
        onRemove: () => navigateWith({ researchArea: undefined }, true)
      });
    }

    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeParams, filterOptions, directoryData?.activeAuthor]);

  const currentSortValue =
    activeParams.sort === "relevance" && !activeParams.q
      ? "year_desc"
      : (activeParams.sort ?? "year_desc");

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
              <BreadcrumbPage>Research Publications</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <header className="space-y-2">
          <h1 className="text-heading-1 font-semibold tracking-tight text-foreground">
            Research publications
          </h1>
          <p className="max-w-3xl text-body-md text-muted-foreground">
            Explore administratively verified scholarly contributions authored and co-authored by
            academic staff across the university.
          </p>
        </header>

        {/* Active Author Context Banner */}
        {directoryData?.activeAuthor && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-body-sm">
            <div>
              Showing verified publications authored or co-authored by{" "}
              <Link
                href={`/staff/${directoryData.activeAuthor.id}`}
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                {directoryData.activeAuthor.displayName}
              </Link>{" "}
              <span className="text-muted-foreground">
                ({directoryData.activeAuthor.academicRank})
              </span>
              .
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigateWith({ authorId: undefined }, true)}
            >
              Show all authors
            </Button>
          </div>
        )}

        {/* Primary Search Bar */}
        <form
          role="search"
          aria-label="Search verified research publications"
          onSubmit={handleSearchSubmit}
          className="rounded-lg border border-border bg-surface-raised p-4 shadow-xs"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="directory-publication-search" className="text-caption font-medium">
                Search verified publications
              </Label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="directory-publication-search"
                  type="search"
                  value={searchInput}
                  maxLength={PUBLIC_SEARCH_MAX_LENGTH}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by title, author, keyword, venue, or DOI..."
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
                Search
              </Button>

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
                    <SheetTitle>Filter research publications</SheetTitle>
                    <SheetDescription>
                      Narrow verified publications by type, publication year, contributing faculty
                      or department, or assigned research area.
                    </SheetDescription>
                  </SheetHeader>
                  <div className="mt-6">
                    <PublicationDirectoryFilters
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

        {/* Active Filter Chips */}
        {activeChips.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-2"
            aria-label="Active publication filters"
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
          {/* Desktop Filter Sidebar */}
          <aside aria-label="Publication filters" className="hidden lg:block">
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
                <PublicationDirectoryFilters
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
          <section aria-label="Verified research publication results" className="min-w-0 space-y-5">
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-body-sm font-medium text-foreground" aria-live="polite">
                {directoryQuery.isLoading || isUpdating ? (
                  <span className="text-muted-foreground">Searching verified publications…</span>
                ) : directoryData ? (
                  <>
                    <span className="tabular-nums font-semibold">
                      {directoryData.meta.total}
                    </span>{" "}
                    verified {directoryData.meta.total === 1 ? "publication" : "publications"} found
                  </>
                ) : (
                  <span className="text-muted-foreground">Directory status unavailable</span>
                )}
              </p>

              <div className="w-full sm:w-64">
                <SelectField
                  label="Sort by"
                  value={currentSortValue}
                  onValueChange={(value) =>
                    navigateWith({ sort: value as PublicPublicationSortOption }, true)
                  }
                  options={sortOptions}
                />
              </div>
            </div>

            {directoryQuery.isLoading || isUpdating ? (
              <div role="status" className="space-y-4" aria-label="Loading publications">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-52 w-full rounded-lg" />
                ))}
              </div>
            ) : directoryQuery.isError || !directoryData ? (
              <Card>
                <CardContent className="p-0">
                  <ErrorState
                    title="Unable to load research publications"
                    description="We could not retrieve verified publications right now. Please try again."
                    onRetry={() => void directoryQuery.refetch()}
                  />
                </CardContent>
              </Card>
            ) : directoryData.totalVerifiedPublications === 0 ? (
              <Card>
                <CardContent className="p-0">
                  <EmptyState
                    icon={<BookOpen aria-hidden="true" className="size-5" />}
                    title="No verified publications yet"
                    description="Verified research publications will appear here as they become available."
                  />
                </CardContent>
              </Card>
            ) : directoryData.items.length === 0 ? (
              <Card>
                <CardContent className="p-0">
                  <EmptyState
                    icon={<BookOpen aria-hidden="true" className="size-5" />}
                    title="No matching publications"
                    description="Try another publication title, author, keyword, or combination of filters."
                    primaryAction={
                      hasAnyCriteria ? (
                        <Button type="button" size="sm" onClick={handleClearAll}>
                          Browse all verified publications
                        </Button>
                      ) : undefined
                    }
                  />
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="space-y-4">
                  {directoryData.items.map((publication) => (
                    <PublicationCard key={publication.id} publication={publication} />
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
                      label="Research publications pagination"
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
