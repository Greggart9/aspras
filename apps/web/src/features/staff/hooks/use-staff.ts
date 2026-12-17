"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { organizationKeys } from "@/features/departments/query-keys";
import { staffKeys } from "@/features/staff/query-keys";
import type {
  CreateStaffPayload,
  StaffListQueryParams,
  UpdateStaffPayload
} from "@/features/staff/types";
import {
  createStaff,
  deactivateStaff,
  getStaffById,
  listStaff,
  reactivateStaff,
  removeStaffPhoto,
  sendStaffInvitation,
  updateStaff,
  uploadStaffPhoto
} from "@/services/staff.service";

export function useStaffList(params: StaffListQueryParams) {
  return useQuery({
    queryKey: staffKeys.list(params),
    queryFn: ({ signal }) => listStaff(params, signal),
    placeholderData: keepPreviousData
  });
}

export function useStaffDetail(id: string) {
  return useQuery({
    queryKey: staffKeys.detail(id),
    queryFn: ({ signal }) => getStaffById(id, signal),
    enabled: Boolean(id)
  });
}

function invalidateStaffAndOrgCounts(
  queryClient: ReturnType<typeof useQueryClient>,
  staffId?: string
) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: staffKeys.lists() }),
    queryClient.invalidateQueries({ queryKey: staffKeys.summary() }),
    ...(staffId ? [queryClient.invalidateQueries({ queryKey: staffKeys.detail(staffId) })] : []),
    queryClient.invalidateQueries({ queryKey: organizationKeys.departments() }),
    queryClient.invalidateQueries({ queryKey: organizationKeys.summary() })
  ]);
}

export function useCreateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateStaffPayload) => createStaff(payload),
    onSuccess: (result) => invalidateStaffAndOrgCounts(queryClient, result.staff.id)
  });
}

export function useUpdateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateStaffPayload }) =>
      updateStaff(id, payload),
    onSuccess: (staff) => invalidateStaffAndOrgCounts(queryClient, staff.id)
  });
}

export function useSendStaffInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => sendStaffInvitation(id),
    onSuccess: (result) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: staffKeys.detail(result.staff.id) }),
        queryClient.invalidateQueries({ queryKey: staffKeys.lists() })
      ])
  });
}

export function useDeactivateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deactivateStaff(id),
    onSuccess: (staff) => invalidateStaffAndOrgCounts(queryClient, staff.id)
  });
}

export function useReactivateStaff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => reactivateStaff(id),
    onSuccess: (staff) => invalidateStaffAndOrgCounts(queryClient, staff.id)
  });
}

export function useUploadStaffPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadStaffPhoto(id, file),
    onSuccess: (staff) => invalidateStaffAndOrgCounts(queryClient, staff.id)
  });
}

export function useRemoveStaffPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => removeStaffPhoto(id),
    onSuccess: (staff) => invalidateStaffAndOrgCounts(queryClient, staff.id)
  });
}
