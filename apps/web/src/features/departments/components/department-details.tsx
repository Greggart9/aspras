"use client";

import { format } from "date-fns";
import { ErrorState } from "@/components/shared/error-state";
import { LoadingState } from "@/components/shared/loading-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useDepartmentDetail } from "@/features/departments/hooks/use-departments";
import type { Department } from "@/features/departments/types";

interface DepartmentDetailsSheetProps {
  departmentId: string | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (department: Department) => void;
}

export function DepartmentDetailsSheet({
  departmentId,
  onOpenChange,
  onEdit
}: DepartmentDetailsSheetProps) {
  const { data, isLoading, isError, refetch, isRefetching } = useDepartmentDetail(departmentId);

  return (
    <Sheet open={Boolean(departmentId)} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>{data?.name ?? "Department details"}</SheetTitle>
          <SheetDescription>
            Department metadata, parent faculty, and academic staff counts.
          </SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <LoadingState label="Loading department details…" className="p-0">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
          </LoadingState>
        ) : isError || !data ? (
          <ErrorState
            title="Could not load department"
            description="Unable to retrieve this department record. Try again."
            onRetry={() => void refetch()}
            isRetrying={isRefetching}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={data.status} />
              <span className="font-mono text-body-sm text-muted-foreground">{data.code}</span>
            </div>

            <div className="rounded-md border border-border bg-surface p-3 text-body-sm">
              <p className="text-muted-foreground">Parent faculty</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="font-medium text-foreground">
                  {data.faculty.name} ({data.faculty.code})
                </span>
                <StatusBadge status={data.faculty.status} />
              </div>
            </div>

            {data.description && (
              <p className="text-body-md text-foreground">{data.description}</p>
            )}

            <Separator />

            <dl className="grid grid-cols-2 gap-3 text-body-sm">
              <div>
                <dt className="text-muted-foreground">Current staff</dt>
                <dd className="mt-0.5 text-heading-5 tabular-nums">{data.currentStaff}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Total staff (incl. inactive)</dt>
                <dd className="mt-0.5 text-heading-5 tabular-nums">{data.totalStaff}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Created</dt>
                <dd className="mt-0.5 text-foreground">
                  {format(new Date(data.createdAt), "MMM d, yyyy")}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last updated</dt>
                <dd className="mt-0.5 text-foreground">
                  {format(new Date(data.updatedAt), "MMM d, yyyy")}
                </dd>
              </div>
            </dl>

            <Separator />

            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                  onEdit(data);
                }}
              >
                Edit department
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
