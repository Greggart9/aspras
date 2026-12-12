"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/hooks/use-auth";
import { collaboratorKeys } from "@/features/collaborators/query-keys";
import type { CollaboratorRecommendationsParams } from "@/features/collaborators/types";
import {
  fetchCollaboratorFilters,
  fetchCollaboratorRecommendations
} from "@/services/collaborators.service";

export function useCollaboratorRecommendations(params: CollaboratorRecommendationsParams) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: collaboratorKeys.list(userId, params),
    queryFn: () => fetchCollaboratorRecommendations(params),
    enabled: Boolean(userId && user?.role === "STAFF"),
    staleTime: 0
  });
}

export function useCollaboratorDashboardPreview() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: collaboratorKeys.preview(userId),
    queryFn: () => fetchCollaboratorRecommendations({ category: "all", page: 1, limit: 3 }),
    enabled: Boolean(userId && user?.role === "STAFF"),
    staleTime: 0
  });
}

export function useCollaboratorFilters() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  return useQuery({
    queryKey: collaboratorKeys.filters(userId),
    queryFn: fetchCollaboratorFilters,
    enabled: Boolean(userId && user?.role === "STAFF"),
    staleTime: 30_000
  });
}
