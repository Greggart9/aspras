"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { organizationKeys } from "@/features/departments/query-keys";
import type {
  DepartmentListQueryParams,
  DepartmentPayload
} from "@/features/departments/types";
import {
  archiveDepartment,
  createDepartment,
  getDepartment,
  listDepartments,
  restoreDepartment,
  updateDepartment
} from "@/services/department.service";

export function useDepartments(params: DepartmentListQueryParams) {
  return useQuery({
    queryKey: organizationKeys.departmentList(params),
    queryFn: ({ signal }) => listDepartments(params, signal),
    placeholderData: keepPreviousData
  });
}

export function useDepartmentDetail(id: string | null) {
  return useQuery({
    queryKey: organizationKeys.departmentDetail(id ?? ""),
    queryFn: ({ signal }) => getDepartment(id!, signal),
    enabled: Boolean(id)
  });
}

function invalidateOrganizationData(queryClient: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: organizationKeys.departments() }),
    queryClient.invalidateQueries({ queryKey: organizationKeys.faculties() }),
    queryClient.invalidateQueries({ queryKey: organizationKeys.summary() })
  ]);
}

export function useCreateDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: DepartmentPayload) => createDepartment(payload),
    onSuccess: () => invalidateOrganizationData(queryClient)
  });
}

export function useUpdateDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<DepartmentPayload> }) =>
      updateDepartment(id, payload),
    onSuccess: () => invalidateOrganizationData(queryClient)
  });
}

export function useArchiveDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => archiveDepartment(id),
    onSuccess: () => invalidateOrganizationData(queryClient)
  });
}

export function useRestoreDepartment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => restoreDepartment(id),
    onSuccess: () => invalidateOrganizationData(queryClient)
  });
}
