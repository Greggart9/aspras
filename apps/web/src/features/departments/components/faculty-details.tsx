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
import { useFacultyDetail } from "@/features/departments/hooks/use-faculties";
import type { Faculty } from "@/features/departments/types";

interface FacultyDetailsSheetProps {
  facultyId: string | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (faculty: Faculty) => void;
}

export function FacultyDetailsSheet({
  facultyId,
  onOpenChange,
  onEdit
}: FacultyDetailsSheetProps) {
  const { data, isLoading, isError, refetch, isRefetching } = useFacultyDetail(facultyId);

  return (
    <Sheet open={Boolean(facultyId)} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>{data?.name ?? "Faculty details"}</SheetTitle>
          <SheetDescription>
            Organizational record metadata and department summary.
          </SheetDescription>
        </SheetHeader>

        {isLoading ? (
          <LoadingState label="Loading faculty details…" className="p-0">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
          </LoadingState>
        ) : isError || !data ? (
          <ErrorState
            title="Could not load faculty"
            description="Unable to retrieve this faculty record. Try again."
            onRetry={() => void refetch()}
            isRetrying={isRefetching}
          />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={data.status} />
              <span className="font-mono text-body-sm text-muted-foreground">{data.code}</span>
            </div>

            {data.description && (
              <p className="text-body-md text-foreground">{data.description}</p>
            )}

            <Separator />

            <dl className="grid grid-cols-2 gap-3 text-body-sm">
              <div>
                <dt className="text-muted-foreground">Active departments</dt>
                <dd className="mt-0.5 text-heading-5 tabular-nums">{data.activeDepartments}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Total departments</dt>
                <dd className="mt-0.5 text-heading-5 tabular-nums">{data.totalDepartments}</dd>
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
                Edit faculty
              </Button>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
