"use client";

import { useEffect, useMemo, useState } from "react";
import type { ColumnDef, ColumnFiltersState, SortingState } from "@tanstack/react-table";
import { format } from "date-fns";
import { Archive, Eye, Landmark, MoreHorizontal, Pencil, RotateCcw } from "lucide-react";
import { DataTable } from "@/components/data-table/data-table";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import {
  useArchiveFaculty,
  useFaculties,
  useRestoreFaculty
} from "@/features/departments/hooks/use-faculties";
import type {
  Faculty,
  OrganizationSortField,
  OrganizationStatusFilter
} from "@/features/departments/types";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { ApiError } from "@/services/api-client";

const PAGE_SIZE = 10;

interface FacultyTableProps {
  onAddFaculty: () => void;
  onViewFaculty: (faculty: Faculty) => void;
  onEditFaculty: (faculty: Faculty) => void;
}

export function FacultyTable({
  onAddFaculty,
  onViewFaculty,
  onEditFaculty
}: FacultyTableProps) {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [status, setStatus] = useState<OrganizationStatusFilter>("all");
  const [sorting, setSorting] = useState<SortingState>([{ id: "name", desc: false }]);
  const [pendingAction, setPendingAction] = useState<{
    faculty: Faculty;
    type: "archive" | "restore";
  } | null>(null);
  const [actionError, setActionError] = useState<string | undefined>(undefined);

  const sortBy = (sorting[0]?.id as OrganizationSortField | undefined) ?? "name";
  const sortOrder = sorting[0]?.desc ? "desc" : "asc";

  const { data, isLoading, isError, refetch, isRefetching } = useFaculties({
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    status,
    sortBy,
    sortOrder
  });

  const archiveMutation = useArchiveFaculty();
  const restoreMutation = useRestoreFaculty();

  const totalPages = data?.meta.totalPages ?? 0;

  useEffect(() => {
    if (totalPages > 0 && page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const hasFilters = status !== "all" || debouncedSearch.trim().length > 0;
  const columnFilters: ColumnFiltersState = status !== "all" ? [{ id: "status", value: status }] : [];

  function clearFilters() {
    setSearchInput("");
    setStatus("all");
    setPage(1);
  }

  const columns = useMemo<ColumnDef<Faculty>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Faculty name",
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="font-medium text-foreground">{row.original.name}</p>
            {row.original.description && (
              <p className="mt-0.5 line-clamp-1 max-w-md text-body-sm text-muted-foreground">
                {row.original.description}
              </p>
            )}
          </div>
        )
      },
      {
        accessorKey: "code",
        header: "Code",
        cell: ({ row }) => <span className="font-mono text-body-sm">{row.original.code}</span>
      },
      {
        id: "departments",
        header: "Departments",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums text-body-sm">
            {row.original.activeDepartments} active / {row.original.totalDepartments} total
          </span>
        )
      },
      {
        accessorKey: "status",
        header: "Status",
        enableSorting: false,
        cell: ({ row }) => <StatusBadge status={row.original.status} />
      },
      {
        accessorKey: "updatedAt",
        header: "Last updated",
        cell: ({ row }) => (
          <span className="text-body-sm text-muted-foreground">
            {format(new Date(row.original.updatedAt), "MMM d, yyyy")}
          </span>
        )
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const faculty = row.original;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${faculty.name}`}
                >
                  <MoreHorizontal aria-hidden="true" className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onViewFaculty(faculty)}>
                  <Eye aria-hidden="true" className="mr-2 size-4" />
                  View details
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onEditFaculty(faculty)}>
                  <Pencil aria-hidden="true" className="mr-2 size-4" />
                  Edit faculty
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {faculty.status === "active" ? (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => {
                      setActionError(undefined);
                      setPendingAction({ faculty, type: "archive" });
                    }}
                  >
                    <Archive aria-hidden="true" className="mr-2 size-4" />
                    Archive faculty
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    onSelect={() => {
                      setActionError(undefined);
                      setPendingAction({ faculty, type: "restore" });
                    }}
                  >
                    <RotateCcw aria-hidden="true" className="mr-2 size-4" />
                    Restore faculty
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        }
      }
    ],
    [onEditFaculty, onViewFaculty]
  );

  return (
    <>
      <DataTable
        label="Faculties"
        data={data?.data ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        loading={isLoading}
        loadingLabel="Loading faculties…"
        errorState={
          isError
            ? {
                title: "Unable to load faculties",
                description: "Unable to load faculties. Try again.",
                onRetry: () => void refetch(),
                isRetrying: isRefetching
              }
            : undefined
        }
        emptyState={
          hasFilters
            ? {
                title: "No matching records",
                description: "Try adjusting your search or filters.",
                primaryAction: (
                  <Button variant="outline" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )
              }
            : {
                title: "No faculties yet",
                description: "Add your first faculty to establish the university's academic structure.",
                icon: <Landmark aria-hidden="true" className="size-5" />,
                primaryAction: <Button onClick={onAddFaculty}>Add faculty</Button>
              }
        }
        search={{
          label: "Search faculties",
          placeholder: "Search faculties...",
          value: searchInput,
          onValueChange: (next) => {
            setSearchInput(next);
            setPage(1);
          }
        }}
        filters={{
          manual: true,
          state: columnFilters,
          onClear: clearFilters,
          controls: (
            <div className="min-w-40">
              <label htmlFor="faculty-status-filter" className="mb-1 block text-caption text-muted-foreground">
                Status
              </label>
              <Select
                value={status}
                onValueChange={(value) => {
                  setStatus(value as OrganizationStatusFilter);
                  setPage(1);
                }}
              >
                <SelectTrigger id="faculty-status-filter" aria-label="Filter faculties by status">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )
        }}
        sorting={{
          manual: true,
          state: sorting,
          onChange: (updater) => {
            setSorting(updater);
            setPage(1);
          }
        }}
        pagination={{
          mode: "manual",
          pageIndex: page - 1,
          pageSize: PAGE_SIZE,
          pageCount: totalPages,
          onPageChange: (nextZeroIndex) => setPage(nextZeroIndex + 1)
        }}
      />

      <ConfirmationDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingAction(null);
            setActionError(undefined);
          }
        }}
        title={pendingAction?.type === "archive" ? "Archive faculty?" : "Restore faculty?"}
        description={
          pendingAction?.type === "archive"
            ? "This faculty will no longer be available for new active department assignments. Existing historical records will be preserved."
            : "This faculty will become active again for new department assignments. Previously archived departments will remain archived until explicitly restored."
        }
        confirmLabel={pendingAction?.type === "archive" ? "Archive faculty" : "Restore faculty"}
        variant={pendingAction?.type === "archive" ? "destructive" : "default"}
        failureMessage={actionError ?? "The action could not be completed. Try again."}
        onConfirm={async () => {
          if (!pendingAction) return;
          setActionError(undefined);
          try {
            if (pendingAction.type === "archive") {
              await archiveMutation.mutateAsync(pendingAction.faculty.id);
              toast.success("Faculty archived successfully.");
            } else {
              await restoreMutation.mutateAsync(pendingAction.faculty.id);
              toast.success("Faculty restored successfully.");
            }
          } catch (error) {
            const message =
              error instanceof ApiError
                ? error.message
                : "The action could not be completed. Try again.";
            setActionError(message);
            throw error;
          }
        }}
      />
    </>
  );
}
