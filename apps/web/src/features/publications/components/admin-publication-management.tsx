"use client";

import { useMemo, useState } from "react";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { format } from "date-fns";
import { BookOpen, CheckCircle2, ClipboardCheck, Clock, Eye, XCircle } from "lucide-react";
import Link from "next/link";
import { StatCard } from "@/components/charts/stat-card";
import { DataTable } from "@/components/data-table/data-table";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDepartments } from "@/features/departments/hooks/use-departments";
import { useFaculties } from "@/features/departments/hooks/use-faculties";
import {
  PUBLICATION_TYPE_LABELS,
  PUBLICATION_TYPES,
  type PublicationType
} from "@/features/publications/constants";
import {
  useAdminPublications,
  useAdminPublicationSummary
} from "@/features/publications/hooks/use-publications";
import type {
  AdminPublicationListItem,
  AdminPublicationListParams
} from "@/features/publications/types";
import { PublicationStatusBadge } from "./publication-status-badge";

const TYPE_OPTIONS: SelectOption[] = [
  { value: "all", label: "All types" },
  ...PUBLICATION_TYPES.map((t) => ({ value: t, label: PUBLICATION_TYPE_LABELS[t] }))
];

const PAGE_SIZE = 10;

export function AdminPublicationManagement() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"PENDING" | "VERIFIED" | "REJECTED" | "all">("PENDING");
  const [publicationType, setPublicationType] = useState<"all" | PublicationType>("all");
  const [facultyId, setFacultyId] = useState("all");
  const [departmentId, setDepartmentId] = useState("all");
  const [sorting, setSorting] = useState<SortingState>([{ id: "submittedAt", desc: false }]);

  const facultiesQuery = useFaculties({ page: 1, limit: 100, status: "all" });
  const departmentsQuery = useDepartments({
    page: 1,
    limit: 100,
    status: "all",
    facultyId: facultyId === "all" ? undefined : facultyId
  });

  const facultyOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All faculties (submitter)" }];
    for (const f of facultiesQuery.data?.data ?? []) {
      base.push({ value: f.id, label: `${f.name} (${f.code})` });
    }
    return base;
  }, [facultiesQuery.data]);

  const departmentOptions = useMemo<SelectOption[]>(() => {
    const base: SelectOption[] = [{ value: "all", label: "All departments (submitter)" }];
    for (const d of departmentsQuery.data?.data ?? []) {
      base.push({ value: d.id, label: `${d.name} (${d.code})` });
    }
    return base;
  }, [departmentsQuery.data]);

  const sortEntry = sorting[0];
  const queryParams: AdminPublicationListParams = {
    page,
    limit: PAGE_SIZE,
    search: search.trim() || undefined,
    status,
    publicationType: publicationType === "all" ? undefined : publicationType,
    facultyId: facultyId === "all" ? undefined : facultyId,
    departmentId: departmentId === "all" ? undefined : departmentId,
    sortBy: (sortEntry?.id as AdminPublicationListParams["sortBy"]) ?? "submittedAt",
    sortOrder: sortEntry?.desc ? "desc" : "asc"
  };

  const summaryQuery = useAdminPublicationSummary();
  const listQuery = useAdminPublications(queryParams);

  const activeFilterState = useMemo(() => {
    const filters: Array<{ id: string; value: unknown }> = [];
    if (publicationType !== "all") filters.push({ id: "publicationType", value: publicationType });
    if (facultyId !== "all") filters.push({ id: "facultyId", value: facultyId });
    if (departmentId !== "all") filters.push({ id: "departmentId", value: departmentId });
    return filters;
  }, [publicationType, facultyId, departmentId]);

  function clearFilters() {
    setPublicationType("all");
    setFacultyId("all");
    setDepartmentId("all");
    setSearch("");
    setPage(1);
  }

  const columns = useMemo<ColumnDef<AdminPublicationListItem>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Publication",
        enableSorting: true,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="min-w-0 max-w-md space-y-1">
              <Link
                href={`/admin/publications/${item.id}`}
                className="line-clamp-2 font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                {item.title}
              </Link>
              <p className="truncate text-caption text-muted-foreground">
                {item.venue ?? "Venue not provided"} · {item.authorCount}{" "}
                {item.authorCount === 1 ? "author" : "authors"}
              </p>
            </div>
          );
        }
      },
      {
        id: "submittedBy",
        header: "Submitting staff",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="min-w-0 space-y-0.5">
            <p className="text-body-sm font-medium text-foreground">
              {row.original.submittedBy.displayName}
            </p>
            <p className="text-caption text-muted-foreground">
              {row.original.submittedBy.department.name} ({row.original.submittedBy.department.code})
            </p>
          </div>
        )
      },
      {
        accessorKey: "publicationType",
        header: "Type",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-body-sm text-foreground">
            {PUBLICATION_TYPE_LABELS[row.original.publicationType]}
          </span>
        )
      },
      {
        id: "year",
        accessorKey: "publicationYear",
        header: "Year",
        enableSorting: true,
        cell: ({ row }) => (
          <span className="tabular-nums text-body-sm text-foreground">
            {row.original.publicationYear ?? "—"}
          </span>
        )
      },
      {
        accessorKey: "submittedAt",
        header: "Submitted",
        enableSorting: true,
        cell: ({ row }) => (
          <span className="text-caption text-muted-foreground">
            {row.original.submittedAt ? format(new Date(row.original.submittedAt), "PP") : "—"}
          </span>
        )
      },
      {
        accessorKey: "status",
        header: "Status",
        enableSorting: true,
        cell: ({ row }) => <PublicationStatusBadge status={row.original.status} />
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const reviewHref = `/admin/publications/${item.id}`;
          return item.status === "PENDING" ? (
            <Button asChild size="sm">
              <Link href={reviewHref}>
                <ClipboardCheck aria-hidden="true" className="size-3.5" />
                Review publication
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link href={reviewHref}>
                <Eye aria-hidden="true" className="size-3.5" />
                View details
              </Link>
            </Button>
          );
        }
      }
    ],
    []
  );

  const totalPages = listQuery.data?.meta.totalPages ?? 1;
  const hasFilters = Boolean(
    search.trim() || publicationType !== "all" || facultyId !== "all" || departmentId !== "all"
  );

  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="Research Publications"
        description="Review and verify scholarly contributions submitted by university academic staff."
      />

      {summaryQuery.isError && !summaryQuery.data ? (
        <ErrorState
          title="Review summary unavailable"
          description="Unable to load publication review counts right now."
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Pending review"
            value={summaryQuery.data?.pendingReview}
            loading={summaryQuery.isLoading}
            icon={<Clock className="size-5" />}
          />
          <StatCard
            label="Verified"
            value={summaryQuery.data?.verified}
            loading={summaryQuery.isLoading}
            icon={<CheckCircle2 className="size-5" />}
          />
          <StatCard
            label="Rejected"
            value={summaryQuery.data?.rejected}
            loading={summaryQuery.isLoading}
            icon={<XCircle className="size-5" />}
          />
          <StatCard
            label="Total submitted"
            value={summaryQuery.data?.totalSubmitted}
            description="Excludes private staff drafts"
            loading={summaryQuery.isLoading}
            icon={<BookOpen className="size-5" />}
          />
        </div>
      )}

      <Tabs
        value={status}
        onValueChange={(value) => {
          setStatus(value as "PENDING" | "VERIFIED" | "REJECTED" | "all");
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="PENDING">Pending review</TabsTrigger>
          <TabsTrigger value="VERIFIED">Verified</TabsTrigger>
          <TabsTrigger value="REJECTED">Rejected</TabsTrigger>
          <TabsTrigger value="all">All submitted</TabsTrigger>
        </TabsList>
      </Tabs>

      <DataTable
        label="Submitted research publications"
        data={listQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        loading={listQuery.isLoading}
        errorState={
          listQuery.isError
            ? {
                title: "Unable to load review queue",
                description: "Submitted publications could not be retrieved. Please try again.",
                onRetry: () => void listQuery.refetch()
              }
            : undefined
        }
        emptyState={
          hasFilters
            ? {
                title: "No matching publications",
                description: "Try adjusting your search or filters.",
                primaryAction: (
                  <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )
              }
            : status === "PENDING"
              ? {
                  title: "No pending reviews",
                  description: "There are no publications awaiting verification."
                }
              : {
                  title: "No publications found",
                  description: "No submitted publications match this status."
                }
        }
        search={{
          label: "Search submissions",
          placeholder: "Search title, venue, DOI, or submitter...",
          value: search,
          onValueChange: (val) => {
            setSearch(val);
            setPage(1);
          }
        }}
        filters={{
          manual: true,
          state: activeFilterState,
          onClear: clearFilters,
          controls: (
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-44">
                <SelectField
                  label="Type"
                  options={TYPE_OPTIONS}
                  value={publicationType}
                  onValueChange={(val) => {
                    setPublicationType(val as "all" | PublicationType);
                    setPage(1);
                  }}
                />
              </div>
              <div className="w-56">
                <SelectField
                  label="Submitting faculty"
                  options={facultyOptions}
                  value={facultyId}
                  onValueChange={(val) => {
                    setFacultyId(val);
                    setDepartmentId("all");
                    setPage(1);
                  }}
                />
              </div>
              <div className="w-56">
                <SelectField
                  label="Submitting department"
                  options={departmentOptions}
                  value={departmentId}
                  onValueChange={(val) => {
                    setDepartmentId(val);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          )
        }}
        sorting={{
          manual: true,
          state: sorting,
          onChange: (updater) => {
            setSorting((prev) => (typeof updater === "function" ? updater(prev) : updater));
            setPage(1);
          }
        }}
        pagination={{
          mode: "manual",
          pageIndex: page - 1,
          pageSize: PAGE_SIZE,
          pageCount: Math.max(totalPages, 1),
          onPageChange: (nextIndex) => setPage(nextIndex + 1)
        }}
      />
    </section>
  );
}
