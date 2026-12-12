"use client";

import { useQuery } from "@tanstack/react-query";
import type {
  PublicStaffDirectoryParams,
  PublicStaffDirectoryResponse,
  PublicStaffFilterOptions,
  PublicStaffPublicationsResponse
} from "@/features/staff/public-types";
import {
  fetchPublicStaffDirectory,
  fetchPublicStaffFilters,
  fetchPublicStaffPublications
} from "@/services/public-staff.service";

export const publicStaffKeys = {
  all: ["public-staff"] as const,
  directory: (params: PublicStaffDirectoryParams) => ["public-staff", "directory", params] as const,
  filters: () => ["public-staff", "filters"] as const,
  profile: (id: string) => ["public-staff", "profile", id] as const,
  publications: (id: string, page: number, limit: number) =>
    ["public-staff", "publications", id, page, limit] as const
};

export function usePublicStaffDirectory(
  params: PublicStaffDirectoryParams,
  initialData?: PublicStaffDirectoryResponse | null
) {
  return useQuery({
    queryKey: publicStaffKeys.directory(params),
    queryFn: () => fetchPublicStaffDirectory(params),
    initialData: initialData ?? undefined,
    refetchOnMount: (query) => !initialData || query.state.data !== initialData,
    staleTime: 0
  });
}

export function usePublicStaffFilters(initialData?: PublicStaffFilterOptions | null) {
  return useQuery({
    queryKey: publicStaffKeys.filters(),
    queryFn: fetchPublicStaffFilters,
    initialData: initialData ?? undefined,
    staleTime: 30_000
  });
}

export function usePublicStaffPublications(
  staffId: string,
  page: number,
  limit = 6,
  initialData?: PublicStaffPublicationsResponse | null
) {
  return useQuery({
    queryKey: publicStaffKeys.publications(staffId, page, limit),
    queryFn: () => fetchPublicStaffPublications(staffId, page, limit),
    initialData: page === 1 && initialData ? initialData : undefined,
    staleTime: 0
  });
}
