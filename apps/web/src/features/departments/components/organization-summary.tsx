"use client";

import { Archive, Building2, CheckCircle2, Landmark } from "lucide-react";
import { StatCard } from "@/components/charts/stat-card";
import { ErrorState } from "@/components/shared/error-state";
import { useOrganizationSummary } from "@/features/departments/hooks/use-organization-summary";

export function OrganizationSummary() {
  const { data, isLoading, isError, refetch, isRefetching } = useOrganizationSummary();

  if (isError && !data) {
    return (
      <ErrorState
        title="Summary unavailable"
        description="Unable to load organizational summary counts. The management tables below remain available."
        onRetry={() => void refetch()}
        isRetrying={isRefetching}
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Total faculties"
        value={data?.totalFaculties}
        loading={isLoading}
        icon={<Landmark className="size-5" />}
        description={
          data ? `${data.activeFaculties} active · ${data.archivedFaculties} archived` : undefined
        }
      />
      <StatCard
        label="Total departments"
        value={data?.totalDepartments}
        loading={isLoading}
        icon={<Building2 className="size-5" />}
      />
      <StatCard
        label="Active departments"
        value={data?.activeDepartments}
        loading={isLoading}
        icon={<CheckCircle2 className="size-5" />}
      />
      <StatCard
        label="Archived departments"
        value={data?.archivedDepartments}
        loading={isLoading}
        icon={<Archive className="size-5" />}
      />
    </div>
  );
}
