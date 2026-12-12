"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ColumnDef, ColumnFiltersState, SortingState } from "@tanstack/react-table";
import {
  Eye,
  Mail,
  MoreHorizontal,
  Pencil,
  UserCheck,
  UsersRound,
  UserX
} from "lucide-react";
import { DataTable } from "@/components/data-table/data-table";
import { ConfirmationDialog } from "@/components/shared/confirmation-dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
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
import { routes } from "@/config/routes";
import { useDepartments } from "@/features/departments/hooks/use-departments";
import { useFacultyOptions } from "@/features/departments/hooks/use-faculties";
import { ACADEMIC_RANKS, type AcademicRank } from "@/features/staff/constants";
import { StaffEditDialog } from "@/features/staff/components/staff-edit-dialog";
import {
  useDeactivateStaff,
  useReactivateStaff,
  useSendStaffInvitation,
  useStaffList
} from "@/features/staff/hooks/use-staff";
import type {
  StaffListItem,
  StaffSortField,
  StaffStatusFilter
} from "@/features/staff/types";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { ApiError } from "@/services/api-client";

const PAGE_SIZE = 10;

function toBadgeStatus(status: StaffListItem["status"]) {
  return status.toLowerCase() as "active" | "invited" | "inactive";
}

export function StaffTable() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [facultyId, setFacultyId] = useState("all");
  const [departmentId, setDepartmentId] = useState("all");
  const [academicRank, setAcademicRank] = useState<string>("all");
  const [status, setStatus] = useState<StaffStatusFilter>("all");
  const [sorting, setSorting] = useState<SortingState>([{ id: "name", desc: false }]);

  const [editingStaff, setEditingStaff] = useState<StaffListItem | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    staff: StaffListItem;
    type: "deactivate" | "reactivate";
  } | null>(null);
  const [actionError, setActionError] = useState<string | undefined>(undefined);

  const sortBy = (sorting[0]?.id as StaffSortField | undefined) ?? "name";
  const sortOrder = sorting[0]?.desc ? "desc" : "asc";

  // Management filters include archived organizational units for historical staff inspection.
  const { data: facultiesData } = useFacultyOptions("all");
  const { data: departmentsData } = useDepartments({
    page: 1,
    limit: 100,
    facultyId: facultyId !== "all" ? facultyId : undefined,
    status: "all",
    sortBy: "name",
    sortOrder: "asc"
  });

  const faculties = facultiesData?.data ?? [];
  const departments = departmentsData?.data ?? [];

  const { data, isLoading, isError, refetch, isRefetching } = useStaffList({
    page,
    limit: PAGE_SIZE,
    search: debouncedSearch || undefined,
    facultyId: facultyId !== "all" ? facultyId : undefined,
    departmentId: departmentId !== "all" ? departmentId : undefined,
    academicRank: academicRank !== "all" ? (academicRank as AcademicRank) : undefined,
    status,
    sortBy,
    sortOrder
  });

  const inviteMutation = useSendStaffInvitation();
  const deactivateMutation = useDeactivateStaff();
  const reactivateMutation = useReactivateStaff();

  const totalPages = data?.meta.totalPages ?? 0;

  useEffect(() => {
    if (totalPages > 0 && page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const columnFilters: ColumnFiltersState = [
    ...(facultyId !== "all" ? [{ id: "faculty", value: facultyId }] : []),
    ...(departmentId !== "all" ? [{ id: "department", value: departmentId }] : []),
    ...(academicRank !== "all" ? [{ id: "academicRank", value: academicRank }] : []),
    ...(status !== "all" ? [{ id: "status", value: status }] : [])
  ];
  const hasFilters = columnFilters.length > 0 || debouncedSearch.trim().length > 0;

  function clearFilters() {
    setSearchInput("");
    setFacultyId("all");
    setDepartmentId("all");
    setAcademicRank("all");
    setStatus("all");
    setPage(1);
  }

  const columns = useMemo<ColumnDef<StaffListItem>[]>(
    () => [
      {
        id: "name",
        accessorKey: "displayName",
        header: "Academic staff",
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-3">
            <UserAvatar
              name={row.original.displayName}
              src={row.original.avatarUrl}
              size="sm"
              decorative
            />
            <div className="min-w-0">
              <Link
                href={`/admin/staff/${row.original.id}`}
                className="block truncate font-medium text-foreground no-underline hover:underline"
              >
                {row.original.displayName}
              </Link>
              <p className="truncate text-body-sm text-muted-foreground">{row.original.email}</p>
            </div>
          </div>
        )
      },
      {
        accessorKey: "staffCode",
        header: "Staff ID",
        cell: ({ row }) => <span className="font-mono text-body-sm">{row.original.staffCode}</span>
      },
      {
        id: "department",
        header: "Department",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="min-w-0 text-body-sm">
            <p className="text-foreground">{row.original.department.name}</p>
            <p className="text-muted-foreground">{row.original.faculty.name}</p>
          </div>
        )
      },
      {
        accessorKey: "academicRank",
        header: "Academic rank",
        cell: ({ row }) => <span className="text-body-sm">{row.original.academicRank}</span>
      },
      {
        accessorKey: "status",
        header: "Account status",
        cell: ({ row }) => <StatusBadge status={toBadgeStatus(row.original.status)} />
      },
      {
        id: "actions",
        header: "Actions",
        enableSorting: false,
        cell: ({ row }) => {
          const staff = row.original;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${staff.displayName}`}
                >
                  <MoreHorizontal aria-hidden="true" className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={`/admin/staff/${staff.id}`} className="no-underline">
                    <Eye aria-hidden="true" className="mr-2 size-4" />
                    View details
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setEditingStaff(staff)}>
                  <Pencil aria-hidden="true" className="mr-2 size-4" />
                  Edit information
                </DropdownMenuItem>
                {staff.eligibility.canResendInvitation && (
                  <DropdownMenuItem
                    onSelect={async () => {
                      try {
                        const result = await inviteMutation.mutateAsync(staff.id);
                        toast.success(result.invitation.message);
                      } catch (error) {
                        toast.error(
                          error instanceof ApiError
                            ? error.message
                            : "Unable to send the activation invitation. Try again."
                        );
                      }
                    }}
                  >
                    <Mail aria-hidden="true" className="mr-2 size-4" />
                    {staff.invitationStatus === "NOT_SENT" ? "Send invitation" : "Resend invitation"}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {staff.eligibility.canDeactivate && (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => {
                      setActionError(undefined);
                      setPendingAction({ staff, type: "deactivate" });
                    }}
                  >
                    <UserX aria-hidden="true" className="mr-2 size-4" />
                    Deactivate account
                  </DropdownMenuItem>
                )}
                {staff.status === "INACTIVE" && (
                  <DropdownMenuItem
                    onSelect={() => {
                      setActionError(undefined);
                      setPendingAction({ staff, type: "reactivate" });
                    }}
                  >
                    <UserCheck aria-hidden="true" className="mr-2 size-4" />
                    Reactivate account
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        }
      }
    ],
    [inviteMutation]
  );

  return (
    <>
      <DataTable
        label="Academic staff"
        data={data?.data ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        loading={isLoading}
        loadingLabel="Loading academic staff…"
        errorState={
          isError
            ? {
                title: "Unable to load academic staff",
                description: "Unable to load academic staff records. Try again.",
                onRetry: () => void refetch(),
                isRetrying: isRefetching
              }
            : undefined
        }
        emptyState={
          hasFilters
            ? {
                title: "No matching academic staff",
                description: "Try adjusting your search or filters.",
                primaryAction: (
                  <Button variant="outline" onClick={clearFilters}>
                    Clear filters
                  </Button>
                )
              }
            : {
                title: "No academic staff yet",
                description: "Add your first academic staff member to establish the university's academic directory.",
                icon: <UsersRound aria-hidden="true" className="size-5" />,
                primaryAction: (
                  <Button asChild>
                    <Link href={routes.admin.addStaff}>Add academic staff</Link>
                  </Button>
                )
              }
        }
        search={{
          label: "Search academic staff",
          placeholder: "Search academic staff...",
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
              <div className="min-w-44">
                <label
                  htmlFor="staff-faculty-filter"
                  className="mb-1 block text-caption text-muted-foreground"
                >
                  Faculty
                </label>
                <Select
                  value={facultyId}
                  onValueChange={(value) => {
                    setFacultyId(value);
                    setDepartmentId("all");
                    setPage(1);
                  }}
                >
                  <SelectTrigger id="staff-faculty-filter" aria-label="Filter staff by faculty">
                    <SelectValue placeholder="All faculties" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All faculties</SelectItem>
                    {faculties.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name} ({f.code}){f.status === "archived" ? " — Archived" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-44">
                <label
                  htmlFor="staff-department-filter"
                  className="mb-1 block text-caption text-muted-foreground"
                >
                  Department
                </label>
                <Select
                  value={departmentId}
                  onValueChange={(value) => {
                    setDepartmentId(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger
                    id="staff-department-filter"
                    aria-label="Filter staff by department"
                  >
                    <SelectValue placeholder="All departments" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All departments</SelectItem>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name} ({d.code}){d.status === "archived" ? " — Archived" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-40">
                <label
                  htmlFor="staff-rank-filter"
                  className="mb-1 block text-caption text-muted-foreground"
                >
                  Academic rank
                </label>
                <Select
                  value={academicRank}
                  onValueChange={(value) => {
                    setAcademicRank(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger id="staff-rank-filter" aria-label="Filter staff by academic rank">
                    <SelectValue placeholder="All ranks" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All ranks</SelectItem>
                    {ACADEMIC_RANKS.map((rank) => (
                      <SelectItem key={rank} value={rank}>
                        {rank}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="min-w-36">
                <label
                  htmlFor="staff-status-filter"
                  className="mb-1 block text-caption text-muted-foreground"
                >
                  Status
                </label>
                <Select
                  value={status}
                  onValueChange={(value) => {
                    setStatus(value as StaffStatusFilter);
                    setPage(1);
                  }}
                >
                  <SelectTrigger id="staff-status-filter" aria-label="Filter staff by status">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INVITED">Invited</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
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

      <StaffEditDialog
        open={Boolean(editingStaff)}
        onOpenChange={(open) => {
          if (!open) setEditingStaff(null);
        }}
        staff={editingStaff}
      />

      <ConfirmationDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingAction(null);
            setActionError(undefined);
          }
        }}
        title={
          pendingAction?.type === "deactivate"
            ? "Deactivate academic staff account?"
            : "Reactivate academic staff account?"
        }
        description={
          pendingAction?.type === "deactivate"
            ? "This staff member will no longer be able to sign in and all active sessions will be revoked. Existing academic information and research records will be preserved."
            : pendingAction?.staff.eligibility.previouslyActivated
              ? "The staff member will return to ACTIVE status and will be able to sign in again using their existing valid credentials."
              : "The staff member will return to INVITED status (pending activation) and must complete activation via a new invitation before signing in."
        }
        confirmLabel={
          pendingAction?.type === "deactivate" ? "Deactivate account" : "Reactivate account"
        }
        variant={pendingAction?.type === "deactivate" ? "destructive" : "default"}
        failureMessage={actionError ?? "The action could not be completed. Try again."}
        onConfirm={async () => {
          if (!pendingAction) return;
          setActionError(undefined);
          try {
            if (pendingAction.type === "deactivate") {
              await deactivateMutation.mutateAsync(pendingAction.staff.id);
              toast.success("Academic staff account deactivated.");
            } else {
              const updated = await reactivateMutation.mutateAsync(pendingAction.staff.id);
              toast.success(
                updated.status === "ACTIVE"
                  ? "Academic staff account reactivated."
                  : "Account restored to pending activation (INVITED)."
              );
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
