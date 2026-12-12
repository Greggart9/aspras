"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { organizationKeys } from "@/features/departments/query-keys";
import type { FacultyListQueryParams, FacultyPayload } from "@/features/departments/types";
import {
  archiveFaculty,
  createFaculty,
  getFaculty,
  listFaculties,
  restoreFaculty,
  updateFaculty
} from "@/services/faculty.service";

export function useFaculties(params: FacultyListQueryParams) {
  return useQuery({
    queryKey: organizationKeys.facultyList(params),
    queryFn: ({ signal }) => listFaculties(params, signal),
    placeholderData: keepPreviousData
  });
}

export function useFacultyOptions(status: "all" | "active") {
  return useQuery({
    queryKey: organizationKeys.facultyOptions(status),
    queryFn: ({ signal }) =>
      listFaculties({ page: 1, limit: 100, status, sortBy: "name", sortOrder: "asc" }, signal)
  });
}

export function useFacultyDetail(id: string | null) {
  return useQuery({
    queryKey: organizationKeys.facultyDetail(id ?? ""),
    queryFn: ({ signal }) => getFaculty(id!, signal),
    enabled: Boolean(id)
  });
}

function invalidateOrganizationData(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: organizationKeys.faculties() }),
    queryClient.invalidateQueries({ queryKey: organizationKeys.departments() }),
    queryClient.invalidateQueries({ queryKey: organizationKeys.summary() })
  ]);
}

export function useCreateFaculty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: FacultyPayload) => createFaculty(payload),
    onSuccess: () => invalidateOrganizationData(queryClient)
  });
}

export function useUpdateFaculty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<FacultyPayload> }) =>
      updateFaculty(id, payload),
    onSuccess: () => invalidateOrganizationData(queryClient)
  });
}

export function useArchiveFaculty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => archiveFaculty(id),
    onSuccess: () => invalidateOrganizationData(queryClient)
  });
}

export function useRestoreFaculty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => restoreFaculty(id),
    onSuccess: () => invalidateOrganizationData(queryClient)
  });
}
