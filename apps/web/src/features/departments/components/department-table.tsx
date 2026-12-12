"use client";

import { useEffect, useMemo, useState } from "react";
import type { ColumnDef, ColumnFiltersState, SortingState } from "@tanstack/react-table";
import { format } from "date-fns";
import { Archive, Building2, Eye, MoreHorizontal, Pencil, RotateCcw } from "lucide-react";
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
  useArchiveDepartment,
  useDepartments,
  useRestoreDepartment
} from "@/features/departments/hooks/use-departments";
import { useFacultyOptions } from "@/features/departments/hooks/use-faculties";
import type {
  Department,
  OrganizationSortField,
  OrganizationStatusFilter
} from "@/features/departments/types";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { ApiError } from "@/services/api-client";

const PAGE_SIZE = 10;

interface DepartmentTableProps {
  onAddDepartment: () => void;
  onAddFaculty: () => void;
  onViewDepartment: (department: Department) => void;
  onEditDepartment: (department: Department) => void;
}

export function DepartmentTable({
  onAddDepartment,
  onAddFaculty,
  onViewDepartment,
  onEditDepartment
}: DepartmentTableProps) {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [status, setStatus] = useState<OrganizationStatusFilter>("all");
  const [facultyId, setFacultyId] = useState<string>("all");
  const [sorting, setSorting] = useState<SortingState>([{ id: "name", desc: false }]);
  const [pendingAction, setPendingAction] = useState<{
    department: Department;
    type: "archive" | "restore";
  } | null>(null);
  const [actionError, setActionError] = useState<string | undefined>(undefined);

  const sortBy = (sorting[0]?.id as OrganizationSortField | undefined) ?? "name";
  const sortOrder = sorting[0]?.desc ? "desc" : "asc";

  // Management filters include archived faculties so administrators can inspect historical records.
  const { data: allFacultiesData } = useFacultyOptions("all");
  const allFaculties = allFacultiesData?.data ?? [];
  const hasActiveFaculty = allFaculties.some((f) => f.status === "active");

  const { data, isLoading, isError, refetch, isRefetching } = useDepartments({
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    facultyId: facultyId !== "all" ? facultyId : undefined,
    status,
    sortBy,
    sortOrder
  });

  const archiveMutation = useArchiveDepartment();
  const restoreMutation = useRestoreDepartment();

  const totalPages = data?.meta.totalPages ?? 0;

  useEffect(() => {
    if (totalPages > 0 && page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const columnFilters: ColumnFiltersState = [
    ...(status !== "all" ? [{ id: "status", value: status }] : []),
    ...(facultyId !== "all" ? [{ id: "faculty", value: facultyId }] : [])
  ];
  const hasFilters = columnFilters.length > 0 || debouncedSearch.trim().length > 0;

  function clearFilters() {
    setSearchInput("");
    setStatus("all");
    setFacultyId("all");
    setPage(1);
  }

  const columns = useMemo<ColumnDef<Department>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Department name",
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
        id: "faculty",
        header: "Faculty",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5 text-body-sm">
            <span>{row.original.faculty.name}</span>
            {row.original.faculty.status === "archived" && (
              <StatusBadge status="archived" />
            )}
          </div>
        )
      },
      {
        id: "staff",
        header: "Academic staff",
        enableSorting: false,
        cell: ({ row }) => (
          <span className="tabular-nums text-body-sm">
            {row.original.currentStaff} current / {row.original.totalStaff} total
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
          const department = row.original;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${department.name}`}
                >
                  <MoreHorizontal aria-hidden="true" className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onViewDepartment(department)}>
                  <Eye aria-hidden="true" className="mr-2 size-4" />
                  View details
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onEditDepartment(department)}>
                  <Pencil aria-hidden="true" className="mr-2 size-4" />
                  Edit department
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {department.status === "active" ? (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => {
                      setActionError(undefined);
                      setPendingAction({ department, type: "archive" });
                    }}
                  >
                    <Archive aria-hidden="true" className="mr-2 size-4" />
                    Archive department
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    onSelect={() => {
                      setActionError(undefined);
                      setPendingAction({ department, type: "restore" });
                    }}
                  >
                    <RotateCcw aria-hidden="true" className="mr-2 size-4" />
                    Restore department
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        }
      }
    ],
    [onEditDepartment, onViewDepartment]
  );

  return (
    <>
      <DataTable
        label="Departments"
        data={data?.data ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        loading={isLoading}
        loadingLabel="Loading departments…"
        errorState={
          isError
            ? {
                title: "Unable to load departments",
                description: "Unable to load departments. Try again.",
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
            : hasActiveFaculty || !allFacultiesData
              ? {
                  title: "No departments yet",
                  description: "Create a department and assign it to an existing faculty.",
                  icon: <Building2 aria-hidden="true" className="size-5" />,
                  primaryAction: <Button onClick={onAddDepartment}>Add department</Button>
                }
              : {
                  title: "Active faculty required",
                  description: "Create an active faculty before adding a department.",
                  icon: <Building2 aria-hidden="true" className="size-5" />,
                  primaryAction: <Button onClick={onAddFaculty}>Add faculty</Button>
                }
        }
        search={{
          label: "Search departments",
          placeholder: "Search departments...",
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
            <>
              <div className="min-w-48">
                <label
                  htmlFor="department-faculty-filter"
                  className="mb-1 block text-caption text-muted-foreground"
                >
                  Faculty
                </label>
                <Select
                  value={facultyId}
                  onValueChange={(value) => {
                    setFacultyId(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger
                    id="department-faculty-filter"
                    aria-label="Filter departments by faculty"
                  >
                    <SelectValue placeholder="All faculties" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All faculties</SelectItem>
                    {allFaculties.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name} ({f.code}){f.status === "archived" ? " — Archived" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-40">
                <label
                  htmlFor="department-status-filter"
                  className="mb-1 block text-caption text-muted-foreground"
                >
                  Status
                </label>
                <Select
                  value={status}
                  onValueChange={(value) => {
                    setStatus(value as OrganizationStatusFilter);
                    setPage(1);
                  }}
                >
                  <SelectTrigger
                    id="department-status-filter"
                    aria-label="Filter departments by status"
                  >
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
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
        title={pendingAction?.type === "archive" ? "Archive department?" : "Restore department?"}
        description={
          pendingAction?.type === "archive"
            ? "This department will no longer be available for new academic staff assignments. Its historical academic and research records will be preserved."
            : "This department will become active again for staff assignments. Historical inactive staff accounts will remain inactive."
        }
        confirmLabel={
          pendingAction?.type === "archive" ? "Archive department" : "Restore department"
        }
        variant={pendingAction?.type === "archive" ? "destructive" : "default"}
        failureMessage={actionError ?? "The action could not be completed. Try again."}
        onConfirm={async () => {
          if (!pendingAction) return;
          setActionError(undefined);
          try {
            if (pendingAction.type === "archive") {
              await archiveMutation.mutateAsync(pendingAction.department.id);
              toast.success("Department archived successfully.");
            } else {
              await restoreMutation.mutateAsync(pendingAction.department.id);
              toast.success("Department restored successfully.");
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
