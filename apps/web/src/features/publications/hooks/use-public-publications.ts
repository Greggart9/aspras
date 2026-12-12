"use client";

import { useQuery } from "@tanstack/react-query";
import type {
  PublicPublicationDirectoryParams,
  PublicPublicationDirectoryResponse,
  PublicPublicationFilterOptions
} from "@/features/publications/public-types";
import {
  fetchPublicPublicationDirectory,
  fetchPublicPublicationFilters
} from "@/services/public-publication.service";

export const publicPublicationKeys = {
  all: ["public-publications"] as const,
  directory: (params: PublicPublicationDirectoryParams) =>
    ["public-publications", "directory", params] as const,
  filters: () => ["public-publications", "filters"] as const
};

export function usePublicPublicationDirectory(
  params: PublicPublicationDirectoryParams,
  initialData?: PublicPublicationDirectoryResponse | null
) {
  return useQuery({
    queryKey: publicPublicationKeys.directory(params),
    queryFn: () => fetchPublicPublicationDirectory(params),
    initialData: initialData ?? undefined,
    refetchOnMount: (query) => !initialData || query.state.data !== initialData,
    staleTime: 0
  });
}

export function usePublicPublicationFilters(
  initialData?: PublicPublicationFilterOptions | null
) {
  return useQuery({
    queryKey: publicPublicationKeys.filters(),
    queryFn: fetchPublicPublicationFilters,
    initialData: initialData ?? undefined,
    staleTime: 30_000
  });
}
