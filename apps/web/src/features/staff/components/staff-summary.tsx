"use client";

import { Mail, UserCheck, UserX, UsersRound } from "lucide-react";
import { StatCard } from "@/components/charts/stat-card";
import { ErrorState } from "@/components/shared/error-state";
import { useStaffSummary } from "@/features/staff/hooks/use-staff-summary";

export function StaffSummary() {
  const { data, isLoading, isError, refetch, isRefetching } = useStaffSummary();

  if (isError && !data) {
    return (
      <ErrorState
        title="Summary unavailable"
        description="Unable to load academic staff counts. The directory below remains available."
        onRetry={() => void refetch()}
        isRetrying={isRefetching}
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Total academic staff"
        value={data?.totalStaff}
        loading={isLoading}
        icon={<UsersRound className="size-5" />}
      />
      <StatCard
        label="Active accounts"
        value={data?.activeAccounts}
        loading={isLoading}
        icon={<UserCheck className="size-5" />}
      />
      <StatCard
        label="Pending activation"
        value={data?.invitedAccounts}
        loading={isLoading}
        icon={<Mail className="size-5" />}
      />
      <StatCard
        label="Inactive accounts"
        value={data?.inactiveAccounts}
        loading={isLoading}
        icon={<UserX className="size-5" />}
      />
    </div>
  );
}
