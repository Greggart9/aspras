"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { analyticsKeys } from "@/features/analytics/query-keys";
import type {
  AdminResearchAnalyticsParams,
  AdminStaffAnalyticsParams,
  StaffAnalyticsFilterParams
} from "@/features/analytics/types";
import {
  downloadAnalyticsCsv,
  fetchAdminAnalyticsFilterOptions,
  fetchAdminCollaborationAnalytics,
  fetchAdminDashboardSummary,
  fetchAdminIntelligenceCoverage,
  fetchAdminResearchAnalytics,
  fetchAdminResearchAreasAnalytics,
  fetchAdminStaffAnalytics,
  fetchStaffAnalytics,
  fetchStaffDashboardSummary
} from "@/services/analytics.service";

export function useStaffDashboardSummary() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: analyticsKeys.staffDashboard(userId),
    queryFn: fetchStaffDashboardSummary,
    enabled: Boolean(userId && user?.role === "STAFF"),
    staleTime: 0
  });
}

export function useStaffAnalytics(params: StaffAnalyticsFilterParams) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: analyticsKeys.staffAnalytics(userId, params),
    queryFn: () => fetchStaffAnalytics(params),
    enabled: Boolean(userId && user?.role === "STAFF"),
    staleTime: 0
  });
}

export function useAdminDashboardSummary() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: analyticsKeys.adminDashboard(userId),
    queryFn: fetchAdminDashboardSummary,
    enabled: Boolean(userId && user?.role === "ADMIN"),
    staleTime: 0
  });
}

export function useAdminAnalyticsFilterOptions() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: analyticsKeys.adminFilters(userId),
    queryFn: fetchAdminAnalyticsFilterOptions,
    enabled: Boolean(userId && user?.role === "ADMIN"),
    staleTime: 30_000
  });
}

export function useAdminStaffAnalytics(
  params: AdminStaffAnalyticsParams,
  enabled = true
) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: analyticsKeys.adminStaff(userId, params),
    queryFn: () => fetchAdminStaffAnalytics(params),
    enabled: Boolean(enabled && userId && user?.role === "ADMIN"),
    staleTime: 0
  });
}

export function useAdminResearchAnalytics(
  params: AdminResearchAnalyticsParams,
  enabled = true
) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: analyticsKeys.adminResearch(userId, params),
    queryFn: () => fetchAdminResearchAnalytics(params),
    enabled: Boolean(enabled && userId && user?.role === "ADMIN"),
    staleTime: 0
  });
}

export function useAdminResearchAreasAnalytics(
  params: AdminResearchAnalyticsParams,
  enabled = true
) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: analyticsKeys.adminResearchAreas(userId, params),
    queryFn: () => fetchAdminResearchAreasAnalytics(params),
    enabled: Boolean(enabled && userId && user?.role === "ADMIN"),
    staleTime: 0
  });
}

export function useAdminCollaborationAnalytics(
  params: AdminResearchAnalyticsParams,
  enabled = true
) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: analyticsKeys.adminCollaboration(userId, params),
    queryFn: () => fetchAdminCollaborationAnalytics(params),
    enabled: Boolean(enabled && userId && user?.role === "ADMIN"),
    staleTime: 0
  });
}

export function useAdminIntelligenceCoverage(enabled = true) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: analyticsKeys.adminIntelligence(userId),
    queryFn: fetchAdminIntelligenceCoverage,
    enabled: Boolean(enabled && userId && user?.role === "ADMIN"),
    staleTime: 0
  });
}

export function useAnalyticsCsvDownload() {
  return useMutation({
    mutationFn: ({
      apiRelativePath,
      fallbackFilename
    }: {
      apiRelativePath: string;
      fallbackFilename: string;
    }) => downloadAnalyticsCsv(apiRelativePath, fallbackFilename)
  });
}
