"use client";

import { useMemo, useState } from "react";
import type { ColumnDef, SortingState } from "@tanstack/react-table";
import { format } from "date-fns";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileEdit,
  Plus,
  Send,
  Trash2,
  Eye
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { StatCard } from "@/components/charts/stat-card";
import { DataTable } from "@/components/data-table/data-table";
import { SelectField, type SelectOption } from "@/components/forms/select-field";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { routes } from "@/config/routes";
import {
  PUBLICATION_STATUS_LABELS,
  PUBLICATION_STATUSES,
  PUBLICATION_TYPE_LABELS,
  PUBLICATION_TYPES,
  type PublicationStatus,
  type PublicationType
} from "@/features/publications/constants";
import {
  useDeletePublicationDraft,
  useMyPublications,
  useMyPublicationSummary,
  useSubmitPublication
} from "@/features/publications/hooks/use-publications";
import type {
  PublicationRelationshipFilter,
  StaffPublicationListItem,
  StaffPublicationListParams
} from "@/features/publications/types";
import { ApiError } from "@/services/api-client";
import { PublicationStatusBadge } from "./publication-status-badge";

const STATUS_OPTIONS: SelectOption[] = [
  { value: "all", label: "All statuses" },
  ...PUBLICATION_STATUSES.map((s) => ({ value: s, label: PUBLICATION_STATUS_LABELS[s] }))
];

const TYPE_OPTIONS: SelectOption[] = [
  { value: "all", label: "All types" },
  ...PUBLICATION_TYPES.map((t) => ({ value: t, label: PUBLICATION_TYPE_LABELS[t] }))
];

const PAGE_SIZE = 10;

export function StaffPublicationManagement() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [relationship, setRelationship] = useState<PublicationRelationshipFilter>("all");
  const [status, setStatus] = useState<"all" | PublicationStatus>("all");
  const [publicationType, setPublicationType] = useState<"all" | PublicationType>("all");
  const [sorting, setSorting] = useState<SortingState>([{ id: "updatedAt", desc: true }]);

  const [deletingDraft, setDeletingDraft] = useState<StaffPublicationListItem | null>(null);
  const [submittingDraft, setSubmittingDraft] = useState<StaffPublicationListItem | null>(null);

  const sortEntry = sorting[0];
  const queryParams: StaffPublicationListParams = {
    page,
    limit: PAGE_SIZE,
    search: search.trim() || undefined,
    status,
    publicationType: publicationType === "all" ? undefined : publicationType,
    relationship,
    sortBy: (sortEntry?.id as StaffPublicationListParams["sortBy"]) ?? "updatedAt",
    sortOrder: sortEntry?.desc === false ? "asc" : "desc"
  };

  const summaryQuery = useMyPublicationSummary();
  const listQuery = useMyPublications(queryParams);
  const deleteMutation = useDeletePublicationDraft();
  const submitMutation = useSubmitPublication();

  const activeFilterState = useMemo(() => {
    const filters: Array<{ id: string; value: unknown }> = [];
    if (status !== "all") filters.push({ id: "status", value: status });
    if (publicationType !== "all") filters.push({ id: "publicationType", value: publicationType });
    return filters;
  }, [status, publicationType]);

  function clearFilters() {
    setStatus("all");
    setPublicationType("all");
    setSearch("");
    setPage(1);
  }

  async function confirmDeleteDraft() {
    if (!deletingDraft) return;
    try {
      await deleteMutation.mutateAsync(deletingDraft.id);
      toast.success("Draft removed.");
      setDeletingDraft(null);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Unable to remove draft.");
      throw error;
    }
  }

  async function confirmSubmitDraft() {
    if (!submittingDraft) return;
    try {
      await submitMutation.mutateAsync(submittingDraft.id);
      toast.success("Publication submitted for verification.");
      setSubmittingDraft(null);
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Complete all required fields in the draft before submitting."
      );
      throw error;
    }
  }

  const columns = useMemo<ColumnDef<StaffPublicationListItem>[]>(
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
                href={`/dashboard/publications/${item.id}/edit`}
                className="line-clamp-2 font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                {item.title}
              </Link>
              <p className="truncate text-caption text-muted-foreground">
                {item.venue ?? "Venue not specified"} · {item.authorCount}{" "}
                {item.authorCount === 1 ? "author" : "authors"}
              </p>
              {item.latestRejectionReason && (
                <p className="line-clamp-1 text-caption text-destructive">
                  Changes required: {item.latestRejectionReason}
                </p>
              )}
            </div>
          );
        }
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
        id: "relationship",
        header: "Role",
        enableSorting: false,
        cell: ({ row }) => (
          <Badge variant={row.original.relationship === "SUBMITTER" ? "secondary" : "outline"}>
            {row.original.relationship === "SUBMITTER" ? "Submitter" : "Co-author"}
          </Badge>
        )
      },
      {
        accessorKey: "status",
        header: "Status",
        enableSorting: true,
        cell: ({ row }) => <PublicationStatusBadge status={row.original.status} />
      },
      {
        accessorKey: "updatedAt",
        header: "Updated",
        enableSorting: true,
        cell: ({ row }) => (
          <span className="text-caption text-muted-foreground">
            {format(new Date(row.original.updatedAt), "PP")}
          </span>
        )
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const item = row.original;
          const editHref = `/dashboard/publications/${item.id}/edit`;
          return (
            <div className="flex flex-wrap items-center gap-1">
              {item.eligibility.canEdit ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={editHref}>
                    <FileEdit aria-hidden="true" className="size-3.5" />
                    {item.status === "REJECTED" ? "Edit & resubmit" : "Edit"}
                  </Link>
                </Button>
              ) : (
                <Button asChild variant="ghost" size="sm">
                  <Link href={editHref}>
                    <Eye aria-hidden="true" className="size-3.5" />
                    View
                  </Link>
                </Button>
              )}

              {item.eligibility.canSubmit && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Submit ${item.title} for verification`}
                  onClick={() => setSubmittingDraft(item)}
                >
                  <Send aria-hidden="true" className="size-3.5" />
                  Submit
                </Button>
              )}

              {item.eligibility.canDeleteDraft && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove draft ${item.title}`}
                  onClick={() => setDeletingDraft(item)}
                >
                  <Trash2 aria-hidden="true" className="size-4 text-destructive" />
                </Button>
              )}
            </div>
          );
        }
      }
    ],
    []
  );

  const totalPages = listQuery.data?.meta.totalPages ?? 1;
  const hasFilters = Boolean(search.trim() || status !== "all" || publicationType !== "all" || relationship !== "all");

  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="My Publications"
        description="Manage research publications linked to your academic staff profile and track their verification status."
        primaryAction={
          <Button asChild>
            <Link href={routes.dashboard.addPublication}>
              <Plus aria-hidden="true" className="size-4" />
              Add publication
            </Link>
          </Button>
        }
      />

      {summaryQuery.isError && !summaryQuery.data ? (
        <ErrorState
          title="Publication counts unavailable"
          description="Summary metrics could not be loaded right now. Your publications table remains available below."
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Verified output"
            value={summaryQuery.data?.verified}
            description="Eligible verified research publications"
            loading={summaryQuery.isLoading}
            icon={<CheckCircle2 className="size-5" />}
          />
          <StatCard
            label="Pending review"
            value={summaryQuery.data?.pendingReview}
            description="Awaiting administrator verification"
            loading={summaryQuery.isLoading}
            icon={<Clock className="size-5" />}
          />
          <StatCard
            label="Drafts"
            value={summaryQuery.data?.drafts}
            description="Private unpublished drafts"
            loading={summaryQuery.isLoading}
            icon={<FileEdit className="size-5" />}
          />
          <StatCard
            label="Total authorized"
            value={summaryQuery.data?.totalAuthorized}
            description={
              summaryQuery.data
                ? `${summaryQuery.data.submittedByMe} submitted · ${summaryQuery.data.coAuthored} co-authored · ${summaryQuery.data.rejected} rejected`
                : undefined
            }
            loading={summaryQuery.isLoading}
            icon={<BookOpen className="size-5" />}
          />
        </div>
      )}

      <Tabs
        value={relationship}
        onValueChange={(value) => {
          setRelationship(value as PublicationRelationshipFilter);
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="all">All authorized</TabsTrigger>
          <TabsTrigger value="submitted">Submitted by me</TabsTrigger>
          <TabsTrigger value="coauthored">Co-authored</TabsTrigger>
        </TabsList>
      </Tabs>

      <DataTable
        label="My publications"
        data={listQuery.data?.data ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        loading={listQuery.isLoading}
        errorState={
          listQuery.isError
            ? {
                title: "Unable to load publications",
                description: "Your publications could not be retrieved. Please try again.",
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
            : {
                title: "You have not added any publications yet",
                description: "Start a draft or submit a completed research publication for verification.",
                primaryAction: (
                  <Button asChild size="sm">
                    <Link href={routes.dashboard.addPublication}>Add publication</Link>
                  </Button>
                )
              }
        }
        search={{
          label: "Search publications",
          placeholder: "Search title, venue, DOI, or keyword...",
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
                  label="Status"
                  options={STATUS_OPTIONS}
                  value={status}
                  onValueChange={(val) => {
                    setStatus(val as "all" | PublicationStatus);
                    setPage(1);
                  }}
                />
              </div>
              <div className="w-48">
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

      <ConfirmationDialog
        open={Boolean(deletingDraft)}
        onOpenChange={(open) => {
          if (!open) setDeletingDraft(null);
        }}
        title="Remove publication draft?"
        description="This unpublished draft and its draft author list will be permanently removed."
        confirmLabel="Remove draft"
        variant="destructive"
        onConfirm={confirmDeleteDraft}
      />

      <ConfirmationDialog
        open={Boolean(submittingDraft)}
        onOpenChange={(open) => {
          if (!open) setSubmittingDraft(null);
        }}
        title="Submit publication for verification?"
        description="Your publication will be reviewed by an administrator. You will not be able to edit it while verification is pending."
        confirmLabel="Submit for verification"
        onConfirm={confirmSubmitDraft}
      />
    </section>
  );
}
